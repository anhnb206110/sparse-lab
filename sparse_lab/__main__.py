"""Command line entry point: python -m sparse_lab [--host 127.0.0.1] [--port 8765]."""
import argparse

import uvicorn


def main():
    parser = argparse.ArgumentParser(prog="python -m sparse_lab", description="Run the Sparse Lab web app.")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--host", default="127.0.0.1", help="use 0.0.0.0 to accept connections from other machines")
    args = parser.parse_args()
    uvicorn.run("sparse_lab.server:app", host=args.host, port=args.port)


if __name__ == "__main__":
    main()
