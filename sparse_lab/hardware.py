"""Read available physical RAM without WMI privileges or extra dependencies."""
import ctypes
import json
import os
import platform


def memory_info():
    if os.name == "nt":
        class MemoryStatus(ctypes.Structure):
            _fields_ = [("length", ctypes.c_ulong), ("load", ctypes.c_ulong)] + [
                (name, ctypes.c_ulonglong) for name in (
                    "total", "available", "total_page", "available_page", "total_virtual", "available_virtual", "extended")]
        info = MemoryStatus()
        info.length = ctypes.sizeof(info)
        if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(info)):
            return None
        return {"total_bytes": info.total, "available_bytes": info.available,
                "cpu_threads": os.cpu_count(), "processor": platform.processor()}
    return _linux_memory_info()


def _read_int(path):
    try:
        text = open(path, encoding="ascii").read().strip()
    except OSError:
        return None
    return int(text) if text.isdigit() else None


def _linux_memory_info():
    """Physical RAM from /proc/meminfo, capped by the cgroup limit inside containers."""
    try:
        fields = {}
        with open("/proc/meminfo", encoding="ascii") as fh:
            for line in fh:
                key, value = line.split(":", 1)
                fields[key] = int(value.split()[0]) * 1024
    except (OSError, ValueError):
        return None
    total = fields.get("MemTotal")
    available = fields.get("MemAvailable", fields.get("MemFree"))
    if total is None or available is None:
        return None
    limit = _read_int("/sys/fs/cgroup/memory.max") or _read_int("/sys/fs/cgroup/memory/memory.limit_in_bytes")
    if limit and limit < total:
        used = _read_int("/sys/fs/cgroup/memory.current") or _read_int("/sys/fs/cgroup/memory/memory.usage_in_bytes") or 0
        total = limit
        available = min(available, max(limit - used, 0))
    return {"total_bytes": total, "available_bytes": available,
            "cpu_threads": os.cpu_count(), "processor": platform.processor() or platform.machine()}


if __name__ == "__main__":
    print(json.dumps(memory_info(), indent=2))
