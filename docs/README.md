# Documentation

The documentation has been consolidated into four comprehensive guides. Source
artwork and screenshots are kept in their original folders.

| Guide | What it covers |
| --- | --- |
| [clientpdf.md](clientpdf.md) | Plain-English explanation of the whole project, the shop, the drop room, what the API does and where everything runs. Start here if you are a client or new to the project. |
| [frontend.md](frontend.md) | React/Vite app, routes, home hero → shop → room flow, components, 3D assets, styling, state, data modes, performance and tests. |
| [backend.md](backend.md) | FastAPI service, every API endpoint, auth, data model, seed, Redis, admin, analytics and backend tests. |
| [devops.md](devops.md) | Local development, Docker Compose, environment variables, production topology, CI/CD, backups, monitoring, scaling, security and troubleshooting. |
| [scaling.md](scaling.md) | What stops the shop at 10,000, 100,000 and 1,000,000 visitors, what was done about it, and what to pay for when. |

## Source material kept in this folder

- `material/` — owner-supplied hoodie collection PDFs, logo options, approved
  product photos and the extracted WebP plates/colourway views. The 3D model
  generator reads from here.
- `material/generated/` — the generated seamless fleece albedo source image.
- `visual-checks/` — screenshots of the finished pages at 360/390/768/1024/1440
  CSS px and key interactive states. These are human QA references, not
  automated visual baselines.

Root-level `README.md`, `DOCKER.md` and `DEPLOYMENT.md` remain the quick-start
entry points; they point into the four guides above for detail.
