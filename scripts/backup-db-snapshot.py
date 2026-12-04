#!/usr/bin/env python3
"""在线备份 SQLite 数据库（WAL 安全），用于生产迁移前的快照。"""
import argparse
import pathlib
import sqlite3


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source", help="app.db 路径")
    parser.add_argument("target", help="输出文件路径")
    args = parser.parse_args()

    src = pathlib.Path(args.source).resolve()
    dst = pathlib.Path(args.target).resolve()
    dst.parent.mkdir(parents=True, exist_ok=True)

    source = sqlite3.connect(f"file:{src.as_posix()}?mode=ro", uri=True)
    target = sqlite3.connect(dst)
    try:
        source.backup(target)
        target.execute("PRAGMA integrity_check").fetchone()
    finally:
        target.close()
        source.close()
    print(dst)


if __name__ == "__main__":
    main()
