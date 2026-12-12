# Dependency and license inventory

The complete resolved npm inventory is in
[`dependency-licenses.csv`](./dependency-licenses.csv). It is generated from
`package-lock.json`, includes development and optional platform dependencies,
and must be refreshed when the lockfile changes.

## Direct dependencies

| Package | Version | License | Purpose |
|---|---:|---|---|
| `@firebase/app` | 0.16.8 | Apache-2.0 | Firebase Web SDK |
| `@firebase/messaging` | 0.13.4 | Apache-2.0 | Web Push registration |
| `@prisma/adapter-pg` | 7.10.1 | Apache-2.0 | Prisma PostgreSQL adapter |
| `@prisma/client` | 7.10.1 | Apache-2.0 | Database client |
| `bcryptjs` | 3.0.3 | BSD-3-Clause | Password hashing |
| `firebase-admin` | 14.6.0 | Apache-2.0 | Server-side FCM |
| `leaflet` | 1.9.4 | BSD-2-Clause | Open-source interactive map renderer |
| `next` | 16.5.1 | MIT | Web framework |
| `pg` | 8.23.1 | MIT | PostgreSQL driver |
| `react` | 19.3.1 | MIT | UI |
| `react-dom` | 19.3.1 | MIT | React DOM renderer |
| `zod` | 4.6.7 | MIT | Runtime input validation |
| `@tailwindcss/turbopack` | 4.3.3 | MIT | CSS integration (development) |
| `eslint` | 10.17.0 | MIT | Linting (development) |
| `eslint-config-next` | 16.5.1 | MIT | Next.js lint rules |
| `prisma` | 7.10.1 | Apache-2.0 | Schema, migrations, and generation |
| `tailwindcss` | 4.3.3 | MIT | Styling |
| `tsx` | 4.23.15 | MIT | TypeScript scripts and tests |
| `typescript` | 5.9.3 | Apache-2.0 | Type checking |
| `dotenv` | 18.0.10 | BSD-2-Clause | Environment configuration |
| `@types/node` | 20.19.43 | MIT | Node.js type definitions |
| `@types/pg` | 8.23.1 | MIT | PostgreSQL type definitions |
| `@types/react` | 19.3.3 | MIT | React type definitions |
| `@types/react-dom` | 19.3.0 | MIT | React DOM type definitions |
| `@types/leaflet` | 1.9.23 | MIT | Leaflet type definitions |

`package-lock.json` is the exact version source for all transitive packages.
The inventory contains an optional LGPL-3.0-or-later `libvips`/Sharp dependency
family; review its notices and distribution obligations for the final hosting
and packaging method. The `limiter@1.1.5` lock entry has no embedded license
field; npm registry metadata identifies it as MIT.

## Runtime services and data

| Component | License / terms status |
|---|---|
| PostgreSQL / PostGIS | Open-source projects; deployed versions and hosting terms are operator-managed and not pinned here. |
| MAGMA Indonesia / PVMBG API and data | Official source is attributed in the UI. API/data license, retention, and hackathon-specific terms are not included in this repository and require organizer/provider confirmation. |
| Firebase Cloud Messaging | The SDKs are Apache-2.0, but the managed FCM service is proprietary; confirm that external services are permitted by the hackathon. |
| AI provider | Optional and not selected in the repository; evaluate its service terms and data processing before enabling. |
| Static illustrations and photos under `public/kentong/` | Asset origins and licenses are not recorded in this repository; obtain proof of rights or replace/attribute before submission. |

No root project `LICENSE` file is present. The project owner must select and
authorize a license for Kentong source code; dependency licenses do not grant
rights to the project code or static assets.
