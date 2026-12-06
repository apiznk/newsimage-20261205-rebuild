# The World in One Day — Saturday 5 December 2026

A make.fun entry for the competition `news-image-20261205`: a program that
writes one image summing up the world news of Saturday 5 December 2026.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `out/entry.png` (1024x1024, PNG). The program uses only the Node
standard library, makes no network requests, and writes the same bytes on
every run.

## The image

A newspaper front page: 12 stories from 8 regions, each with its date, named
people and events, and exact numbers, plus a markets strip and a sources line.
Headlines were researched from live reporting of 5 December 2026 (BBC,
Reuters, AP, The Guardian, Euronews, NPR, CBC, US Army, BLS).

## License

MIT. See `LICENSE`.
