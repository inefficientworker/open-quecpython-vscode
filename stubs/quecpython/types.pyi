# MIT License - Cleanroom QuecPython type stubs
"""Dynamic type creation and names for built-in types in QuecPython."""

from typing import Any, Callable, Dict, Optional, Tuple, Type

FunctionType: Type[Any]
LambdaType: Type[Any]
CodeType: Type[Any]
MappingProxyType: Type[Any]
SimpleNamespace: Type[Any]
GeneratorType: Type[Any]
MethodType: Type[Any]
BuiltinFunctionType: Type[Any]
BuiltinMethodType: Type[Any]
ModuleType: Type[Any]
TracebackType: Type[Any]
FrameType: Type[Any]
GetSetDescriptorType: Type[Any]
MemberDescriptorType: Type[Any]


def new_class(
    name: str,
    bases: Tuple[type, ...] = (),
    kwds: Optional[Dict[str, Any]] = None,
    exec_body: Optional[Callable[[Dict[str, Any]], None]] = None,
) -> type:
    """Create a class object dynamically."""
    ...


def prepare_class(
    name: str,
    bases: Tuple[type, ...] = (),
    kwds: Optional[Dict[str, Any]] = None,
) -> Tuple[type, Dict[str, Any], Dict[str, Any]]:
    """Calculate the appropriate metaclass and create the class namespace."""
    ...
