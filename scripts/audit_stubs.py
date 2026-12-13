#!/usr/bin/env python3
"""Reusable audit tool for cleanroom QuecPython type stubs (`stubs/quecpython`).

Subcommands:
  validate    Check AST syntax, @overload structure, and run Pyright on local stubs.
  diff-stubs  Compare function/method arities & overloads against a reference stubs dir
              (cleanroom-safe: compares only AST arity facts, never copies code).
  wiki        Compare local stubs against QuecPython/wiki Markdown API docs.
  corpus      Run Pyright against real QuecPython codebases using local stubs to find
              real-world call / argument / attribute mismatches.
"""

from __future__ import annotations

import argparse
import ast
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Sequence, Set, Tuple

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_STUBS_DIR = REPO_ROOT / "stubs" / "quecpython"


@dataclass(frozen=True)
class Arity:
    min_pos: int
    max_pos: Optional[int]  # None means unbounded (*args)
    has_varargs: bool = False
    has_kwargs: bool = False
    kwonly_required: Tuple[str, ...] = ()
    kwonly_optional: Tuple[str, ...] = ()
    param_names: Tuple[str, ...] = ()

    def format_range(self) -> str:
        hi = "*" if self.max_pos is None else str(self.max_pos)
        suffix = ""
        if self.has_varargs:
            suffix += ",*args"
        if self.has_kwargs:
            suffix += ",**kwargs"
        if self.kwonly_required or self.kwonly_optional:
            suffix += f",kwonly({len(self.kwonly_required)}+{len(self.kwonly_optional)})"
        return f"[{self.min_pos}..{hi}{suffix}]"


@dataclass
class CallableInfo:
    qualname: str
    file: Path
    line: int
    overloads: List[Arity] = field(default_factory=list)
    impl: Optional[Arity] = None

    @property
    def effective_arities(self) -> List[Arity]:
        if self.overloads:
            return self.overloads
        return [self.impl] if self.impl is not None else []

    @property
    def min_pos(self) -> int:
        arities = self.effective_arities
        return min((a.min_pos for a in arities), default=0)

    @property
    def max_pos(self) -> Optional[int]:
        arities = self.effective_arities
        if not arities:
            return 0
        if any(a.max_pos is None for a in arities):
            return None
        return max(a.max_pos for a in arities if a.max_pos is not None)

    @property
    def has_kwargs(self) -> bool:
        return any(a.has_kwargs for a in self.effective_arities)

    def format_summary(self) -> str:
        arities = self.effective_arities
        if len(arities) > 1:
            return " | ".join(a.format_range() for a in arities)
        if len(arities) == 1:
            return arities[0].format_range()
        return "[]"


def _is_overload_decorator(dec: ast.expr) -> bool:
    if isinstance(dec, ast.Name):
        return dec.id == "overload"
    if isinstance(dec, ast.Attribute):
        return dec.attr == "overload"
    return False


def _is_staticmethod(decs: Sequence[ast.expr]) -> bool:
    for d in decs:
        if isinstance(d, ast.Name) and d.id == "staticmethod":
            return True
    return False


def _is_property(decs: Sequence[ast.expr]) -> bool:
    for d in decs:
        if isinstance(d, ast.Name) and d.id == "property":
            return True
        if isinstance(d, ast.Attribute) and d.attr in ("setter", "deleter"):
            return True
    return False


def _extract_arity(fn: ast.FunctionDef | ast.AsyncFunctionDef, is_method: bool) -> Arity:
    args = fn.args
    pos_args = list(args.posonlyargs) + list(args.args)
    if is_method and not _is_staticmethod(fn.decorator_list) and pos_args:
        if pos_args[0].arg in ("self", "cls"):
            pos_args = pos_args[1:]

    num_pos = len(pos_args)
    num_defaults = len(args.defaults)
    # Defaults align to the right of posonlyargs + args
    min_pos = max(0, num_pos - num_defaults)
    has_varargs = args.vararg is not None
    max_pos = None if has_varargs else num_pos
    has_kwargs = args.kwarg is not None

    kw_req: List[str] = []
    kw_opt: List[str] = []
    for kw_arg, kw_def in zip(args.kwonlyargs, args.kw_defaults):
        if kw_def is None:
            kw_req.append(kw_arg.arg)
        else:
            kw_opt.append(kw_arg.arg)

    return Arity(
        min_pos=min_pos,
        max_pos=max_pos,
        has_varargs=has_varargs,
        has_kwargs=has_kwargs,
        kwonly_required=tuple(kw_req),
        kwonly_optional=tuple(kw_opt),
        param_names=tuple(a.arg for a in pos_args),
    )


def _module_name_from_path(root: Path, file_path: Path) -> str:
    rel = file_path.relative_to(root)
    parts = list(rel.parts)
    stem = Path(parts[-1]).stem
    if stem == "__init__":
        parts = parts[:-1]
    else:
        parts[-1] = stem
    return ".".join(parts)


def parse_stubs_dir(stubs_dir: Path) -> Tuple[Dict[str, CallableInfo], List[str]]:
    """Parse all .pyi (and .py fallback) files in a directory into CallableInfo map."""
    result: Dict[str, CallableInfo] = {}
    errors: List[str] = []

    files: Dict[str, Path] = {}
    for ext in ("*.py", "*.pyi"):  # .pyi overrides .py if both exist
        for p in sorted(stubs_dir.rglob(ext)):
            if any(part.startswith(".") or part == "__pycache__" for part in p.parts):
                continue
            mod = _module_name_from_path(stubs_dir, p)
            if mod:
                files[mod] = p

    for mod, path in sorted(files.items()):
        try:
            source = path.read_text(encoding="utf-8", errors="replace")
            tree = ast.parse(source, filename=str(path))
        except SyntaxError as exc:
            errors.append(f"{path}:{exc.lineno}: SyntaxError: {exc.msg}")
            continue

        def visit_body(body: Sequence[ast.stmt], prefix: str, in_class: bool) -> None:
            for node in body:
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    if _is_property(node.decorator_list):
                        continue
                    qual = f"{prefix}.{node.name}" if prefix else node.name
                    arity = _extract_arity(node, is_method=in_class)
                    info = result.get(qual)
                    if info is None:
                        info = CallableInfo(qualname=qual, file=path, line=node.lineno)
                        result[qual] = info
                    if any(_is_overload_decorator(d) for d in node.decorator_list):
                        info.overloads.append(arity)
                    else:
                        info.impl = arity
                elif isinstance(node, ast.ClassDef):
                    cls_prefix = f"{prefix}.{node.name}" if prefix else node.name
                    visit_body(node.body, cls_prefix, in_class=True)

        visit_body(tree.body, mod, in_class=False)

    return result, errors


def _find_pyright_cmd() -> Optional[List[str]]:
    if shutil.which("pyright"):
        return ["pyright"]
    if shutil.which("pnpm"):
        return ["pnpm", "dlx", "pyright"]
    if shutil.which("npx"):
        return ["npx", "--yes", "pyright"]
    return None


# ---------------------------------------------------------------------------
# Subcommand: validate
# ---------------------------------------------------------------------------

def cmd_validate(args: argparse.Namespace) -> int:
    stubs_dir = Path(args.stubs_dir).resolve()
    callables, parse_errors = parse_stubs_dir(stubs_dir)
    issues = 0

    if parse_errors:
        print("=== Syntax Errors ===")
        for err in parse_errors:
            print(f"  ERROR: {err}")
        issues += len(parse_errors)

    # Check @overload hygiene in .pyi files
    overload_warnings: List[str] = []
    for qual, info in sorted(callables.items()):
        if info.file.suffix != ".pyi":
            continue
        if info.overloads:
            if len(info.overloads) < 2:
                overload_warnings.append(
                    f"  WARN: {info.file.relative_to(stubs_dir)}:{info.line} {qual}: "
                    f"only {len(info.overloads)} @overload variant"
                )
            if info.impl is not None:
                overload_warnings.append(
                    f"  WARN: {info.file.relative_to(stubs_dir)}:{info.line} {qual}: "
                    f"has non-@overload implementation in .pyi stub (PEP 484 forbids this in stubs)"
                )

    if overload_warnings:
        print("=== @overload Hygiene Warnings ===")
        for w in overload_warnings:
            print(w)
        issues += len(overload_warnings)

    print(f"Parsed {len(callables)} callables under {stubs_dir}.")

    if not args.no_pyright:
        pyright_cmd = _find_pyright_cmd()
        if not pyright_cmd:
            print("WARN: pyright not found; skipping Pyright stub validation.", file=sys.stderr)
        else:
            print(f"Running Pyright on {stubs_dir} ...")
            with tempfile.TemporaryDirectory(prefix="quecpy-validate-") as tmp:
                cfg = {
                    "extraPaths": [str(stubs_dir)],
                    "pythonVersion": "3.10",
                    "typeCheckingMode": "basic",
                }
                cfg_path = Path(tmp) / "pyrightconfig.json"
                cfg_path.write_text(json.dumps(cfg), encoding="utf-8")
                proc = subprocess.run(
                    [*pyright_cmd, "-p", str(cfg_path), "--outputjson", str(stubs_dir)],
                    capture_output=True,
                    text=True,
                )
                try:
                    data = json.loads(proc.stdout)
                except json.JSONDecodeError:
                    print(proc.stdout)
                    print(proc.stderr, file=sys.stderr)
                    return 1
                diags = [
                    d for d in data.get("generalDiagnostics", [])
                    if d.get("severity") == "error"
                ]
                files_analyzed = data.get("summary", {}).get("filesAnalyzed", 0)
                print(f"Pyright analyzed {files_analyzed} stub file(s), errors: {len(diags)}")
                for d in diags[:50]:
                    rel = Path(d["file"]).name
                    line = d["range"]["start"]["line"] + 1
                    rule = d.get("rule", "")
                    print(f"  {rel}:{line} [{rule}] {d['message']}")
                issues += len(diags)

    return 1 if issues else 0


# ---------------------------------------------------------------------------
# Subcommand: diff-stubs
# ---------------------------------------------------------------------------

def cmd_diff_stubs(args: argparse.Namespace) -> int:
    local_dir = Path(args.stubs_dir).resolve()
    ref_dir = Path(args.ref_dir).resolve()

    local_map, local_errs = parse_stubs_dir(local_dir)
    ref_map, ref_errs = parse_stubs_dir(ref_dir)

    if local_errs:
        print(f"Local parse errors: {len(local_errs)}", file=sys.stderr)
    if ref_errs:
        print(f"Reference parse errors: {len(ref_errs)}", file=sys.stderr)

    # Filter out dunder methods except __init__
    def _skip(qual: str) -> bool:
        leaf = qual.rsplit(".", 1)[-1]
        if leaf.startswith("__") and leaf.endswith("__") and leaf != "__init__":
            return True
        if args.module and not (qual == args.module or qual.startswith(args.module + ".")):
            return True
        return False

    tighter_min: List[str] = []
    tighter_max: List[str] = []
    overload_diffs: List[str] = []

    shared = sorted(set(local_map.keys()) & set(ref_map.keys()))
    for qual in shared:
        if _skip(qual):
            continue
        loc = local_map[qual]
        ref = ref_map[qual]
        if not loc.effective_arities or not ref.effective_arities:
            continue

        # Case 1: local requires strictly more positional args than ref
        if loc.min_pos > ref.min_pos:
            tighter_min.append(
                f"  {qual} ({loc.file.name}:{loc.line}): "
                f"local={loc.format_summary()}  ref={ref.format_summary()}"
            )
        # Case 2: local accepts strictly fewer positional args than ref
        elif (
            loc.max_pos is not None
            and (ref.max_pos is None or loc.max_pos < ref.max_pos)
        ):
            tighter_max.append(
                f"  {qual} ({loc.file.name}:{loc.line}): "
                f"local={loc.format_summary()}  ref={ref.format_summary()}"
            )
        # Case 3: ref has multiple overloads and local has only one (worth inspecting)
        elif len(ref.overloads) > 1 and len(loc.overloads) <= 1 and args.show_overloads:
            overload_diffs.append(
                f"  {qual} ({loc.file.name}:{loc.line}): "
                f"local={loc.format_summary()}  ref={ref.format_summary()}"
            )

    print(f"Compared {len(shared)} shared callables.")
    print(f"\n=== Local requires MORE args than ref (missing optional/overload): {len(tighter_min)} ===")
    for line in tighter_min:
        print(line)

    print(f"\n=== Local accepts FEWER max args than ref (missing optional/*args): {len(tighter_max)} ===")
    for line in tighter_max:
        print(line)

    if args.show_overloads:
        print(f"\n=== Ref uses @overload, local does not: {len(overload_diffs)} ===")
        for line in overload_diffs:
            print(line)

    return 0


# ---------------------------------------------------------------------------
# Subcommand: wiki
# ---------------------------------------------------------------------------

WIKI_SIG_RE = re.compile(
    r"^>\s*\*\*(?:[A-Za-z_]\w*\s*=\s*)?(?:class\s+)?([A-Za-z_][\w.\s]*?)\(([^)]*)\)\*\*"
)


def _parse_wiki_param_range(param_str: str) -> Tuple[int, Optional[int]]:
    """Parse a QuecPython wiki parameter string like 'a, b=0, [c]' -> (min_pos, max_pos)."""
    s = param_str.strip()
    if not s:
        return (0, 0)
    # Normalize fullwidth commas / spaces
    s = s.replace("，", ",").replace("：", ":")

    # Split top-level commas while tracking bracket depth for [optional]
    min_pos = 0
    max_pos = 0
    has_varargs = False

    # Count optional tokens inside [...] vs outside [...]
    # Simple stateful parser handling nested [a[, b]]
    depth = 0
    token: List[str] = []
    tokens: List[Tuple[str, bool]] = []  # (text, in_brackets)
    in_brackets_at_start = False

    for ch in s:
        if ch == "[":
            if token and "".join(token).strip():
                tokens.append(("".join(token).strip(), in_brackets_at_start))
                token = []
            depth += 1
            in_brackets_at_start = depth > 0
        elif ch == "]":
            if token and "".join(token).strip():
                tokens.append(("".join(token).strip(), in_brackets_at_start))
                token = []
            depth = max(0, depth - 1)
            in_brackets_at_start = depth > 0
        elif ch == ",":
            if token and "".join(token).strip():
                tokens.append(("".join(token).strip(), in_brackets_at_start))
            token = []
            in_brackets_at_start = depth > 0
        else:
            if not token and not ch.isspace():
                in_brackets_at_start = depth > 0
            token.append(ch)

    if token and "".join(token).strip():
        tokens.append(("".join(token).strip(), in_brackets_at_start))

    for tok, is_bracketed in tokens:
        if tok in ("...", "self", "cls"):
            continue
        if tok.startswith("**"):
            continue
        if tok.startswith("*"):
            has_varargs = True
            continue
        max_pos += 1
        if not is_bracketed and "=" not in tok:
            min_pos += 1

    return (min_pos, None if has_varargs else max_pos)


def cmd_wiki(args: argparse.Namespace) -> int:
    local_dir = Path(args.stubs_dir).resolve()
    wiki_dir = Path(args.wiki_dir).resolve()
    local_map, _ = parse_stubs_dir(local_dir)

    # Index local callables by both full qualname and lowercase suffix (Class.method / mod.func)
    by_exact: Dict[str, CallableInfo] = dict(local_map)
    by_lower_pair: Dict[str, List[CallableInfo]] = defaultdict(list)
    for qual, info in local_map.items():
        parts = qual.split(".")
        if len(parts) >= 2:
            by_lower_pair[f"{parts[-2].lower()}.{parts[-1].lower()}"].append(info)
        if len(parts) == 2 and parts[1] == "__init__":
            by_lower_pair[parts[0].lower()].append(info)
        elif len(parts) >= 3 and parts[-1] == "__init__":
            by_lower_pair[f"{parts[-3].lower()}.{parts[-2].lower()}"].append(info)
            by_lower_pair[parts[-2].lower()].append(info)

    md_files = sorted(wiki_dir.rglob("*.md"))
    if (wiki_dir / "zh-cn" / "api").is_dir():
        md_files = sorted((wiki_dir / "zh-cn" / "api").glob("*.md"))

    # Aggregate all documented call forms per symbol (some docs list 2 separate > **...** lines!)
    doc_ranges: Dict[str, List[Tuple[int, Optional[int], str, str]]] = defaultdict(list)

    for md in md_files:
        for lineno, line in enumerate(md.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            m = WIKI_SIG_RE.match(line.strip())
            if not m:
                continue
            raw_name = re.sub(r"\s+", "", m.group(1))
            raw_params = m.group(2)
            lo, hi = _parse_wiki_param_range(raw_params)
            doc_ranges[raw_name].append((lo, hi, f"{md.name}:{lineno}", f"{raw_name}({raw_params})"))

    findings: List[str] = []
    matched = 0

    for raw_name, entries in sorted(doc_ranges.items()):
        # Resolve raw_name against local stubs
        candidates: List[CallableInfo] = []
        if raw_name in by_exact:
            candidates = [by_exact[raw_name]]
        elif f"{raw_name}.__init__" in by_exact:
            candidates = [by_exact[f"{raw_name}.__init__"]]
        else:
            key = raw_name.lower()
            if key in by_lower_pair and len(by_lower_pair[key]) == 1:
                candidates = by_lower_pair[key]

        if not candidates:
            continue

        matched += 1
        loc = candidates[0]
        doc_min = min(e[0] for e in entries)
        doc_max = None if any(e[1] is None for e in entries) else max(e[1] for e in entries if e[1] is not None)

        if loc.min_pos > doc_min:
            sample = entries[0]
            findings.append(
                f"  [min] {loc.qualname} ({loc.file.name}:{loc.line}): "
                f"local={loc.format_summary()} vs wiki=[{doc_min}..{'*' if doc_max is None else doc_max}] "
                f"({sample[2]}: {sample[3]})"
            )
        elif loc.max_pos is not None and (doc_max is None or loc.max_pos < doc_max):
            sample = entries[0]
            findings.append(
                f"  [max] {loc.qualname} ({loc.file.name}:{loc.line}): "
                f"local={loc.format_summary()} vs wiki=[{doc_min}..{'*' if doc_max is None else doc_max}] "
                f"({sample[2]}: {sample[3]})"
            )

    print(f"Matched {matched} documented symbols from {len(md_files)} wiki markdown file(s).")
    print(f"=== Wiki vs Local Stub Arity Mismatches: {len(findings)} ===")
    for f in findings:
        print(f)
    return 0


# ---------------------------------------------------------------------------
# Subcommand: corpus
# ---------------------------------------------------------------------------

RELEVANT_RULES = {
    "reportCallIssue",
    "reportArgumentType",
    "reportAttributeAccessIssue",
    "reportGeneralTypeIssues",
}


def cmd_corpus(args: argparse.Namespace) -> int:
    stubs_dir = Path(args.stubs_dir).resolve()
    corpus_dirs = [Path(p).resolve() for p in args.corpus_dir]

    pyright_cmd = _find_pyright_cmd()
    if not pyright_cmd:
        print("ERROR: pyright is required for `corpus` audit (install pyright or pnpm/npx).", file=sys.stderr)
        return 1

    with tempfile.TemporaryDirectory(prefix="quecpy-corpus-") as tmp:
        cfg = {
            "extraPaths": [str(stubs_dir)],
            "pythonVersion": "3.10",
            "typeCheckingMode": "basic",
            "reportMissingImports": "none",
            "reportMissingModuleSource": "none",
            "reportUndefinedVariable": "none",
            "reportUnboundVariable": "none",
        }
        cfg_path = Path(tmp) / "pyrightconfig.json"
        cfg_path.write_text(json.dumps(cfg), encoding="utf-8")

        print(f"Running Pyright corpus audit on {len(corpus_dirs)} directory(ies) ...")
        proc = subprocess.run(
            [*pyright_cmd, "-p", str(cfg_path), "--outputjson", *(str(d) for d in corpus_dirs)],
            capture_output=True,
            text=True,
        )
        try:
            data = json.loads(proc.stdout)
        except json.JSONDecodeError:
            print(proc.stdout[:2000])
            print(proc.stderr[:2000], file=sys.stderr)
            return 1

    diags = data.get("generalDiagnostics", [])
    grouped: Counter[Tuple[str, str]] = Counter()
    examples: Dict[Tuple[str, str], str] = {}

    for d in diags:
        rule = d.get("rule", "")
        if rule not in RELEVANT_RULES:
            continue
        msg = d.get("message", "").splitlines()[0].strip()
        key = (rule, msg)
        grouped[key] += 1
        if key not in examples:
            file_p = Path(d["file"])
            line = d["range"]["start"]["line"] + 1
            examples[key] = f"{file_p.name}:{line}"

    files_analyzed = data.get("summary", {}).get("filesAnalyzed", 0)
    print(f"Pyright analyzed {files_analyzed} corpus file(s). Total relevant diagnostics: {sum(grouped.values())} ({len(grouped)} unique)")
    for (rule, msg), count in grouped.most_common(args.limit):
        print(f"  [{count:3d}x] [{rule}] {msg}  (e.g. {examples[(rule, msg)]})")
    return 0


# ---------------------------------------------------------------------------
# CLI entry point
# ---------------------------------------------------------------------------

def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Audit QuecPython type stubs for missing overloads and signature drift.")
    parser.add_argument("--stubs-dir", default=str(DEFAULT_STUBS_DIR), help="Path to local stubs directory.")
    sub = parser.add_subparsers(dest="command", required=True)

    p_val = sub.add_parser("validate", help="Validate stub syntax, @overload hygiene, and Pyright checks.")
    p_val.add_argument("--no-pyright", action="store_true", help="Skip running Pyright.")
    p_val.set_defaults(func=cmd_validate)

    p_diff = sub.add_parser("diff-stubs", help="Compare arities/overloads against a reference stubs dir.")
    p_diff.add_argument("--ref-dir", required=True, help="Path to reference stubs directory.")
    p_diff.add_argument("--module", help="Filter to a single module prefix (e.g. machine).")
    p_diff.add_argument("--show-overloads", action="store_true", help="Also list functions where ref uses @overload.")
    p_diff.set_defaults(func=cmd_diff_stubs)

    p_wiki = sub.add_parser("wiki", help="Compare local stubs against QuecPython/wiki Markdown docs.")
    p_wiki.add_argument("--wiki-dir", required=True, help="Path to cloned QuecPython/wiki repo.")
    p_wiki.set_defaults(func=cmd_wiki)

    p_corpus = sub.add_parser("corpus", help="Run Pyright against real QuecPython codebases.")
    p_corpus.add_argument("--corpus-dir", action="append", required=True, help="Codebase directory (repeatable).")
    p_corpus.add_argument("--limit", type=int, default=80, help="Max unique diagnostics to display.")
    p_corpus.set_defaults(func=cmd_corpus)

    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
