# Formify

Formify is a dynamic form builder. Sign up, design a form from a palette of field types,
share a public link, collect responses and review them on an analytics dashboard.

This repository is the Angular frontend. The REST API (NestJS) lives in a separate repository.

**Live demo:** https://formify-sepia.vercel.app – click **Try the demo** to look around a
ready-made account with sample forms and analytics, no sign-up needed.

## Features

- **Accounts** – sign up and log in with email and password; JWT sessions survive a page refresh.
- **Try the demo** – one click on the launch, login or signup page signs in to a shared demo
  account (`POST /auth/demo`) that comes with sample forms and submissions. A small notice
  reminds visitors the account is shared, and its email and password cannot be changed.
- **Form builder** – pick text, email, number, checkbox, radio, dropdown, date and file fields
  from one list, edit the form name and description inline, and click a field on the canvas to
  set its label, type, placeholder, options and required flag or remove it. Publish or edit later.
  Leaving the builder with unsaved changes asks for confirmation.
- **Dashboard** – a table of your forms (cards on phones) with each form's response count and
  last response date, a total for the page, search, preview, a "Link copied" toast when sharing,
  and delete behind a "More actions" menu with an in-page confirmation dialog.
- **Public forms** – anyone with the link can fill in a form: a header with the estimated time
  and number of questions, a two-step progress bar, numbered questions with large option cards,
  error messages that say how to fix the answer, and a review step with an Edit link per answer.
- **Confirmation page** – shows the submission reference and time.
- **Analytics** – one filter bar (form, dates, CSV export); metric cards with context from the
  data (busiest day, "6.4 of 7" fields, most-skipped question); a daily column chart that
  includes days without submissions; field completion bars with rarely answered fields flagged;
  donuts with counts for single-choice questions and percentage bars for multi-select ones
  (Chart.js); and a responses table.
- **Profile** – view account details, update name and email, change password.
- **Resilient UI** – loading states everywhere, friendly messages with a retry button when the
  API is unreachable, responsive down to 320px with a bottom tab bar on phones, WCAG AA colour
  contrast, 44px touch targets, 16px inputs (no iOS zoom), labelled controls and visible
  keyboard focus.

## Screenshots

Try it live with one click: [formify-sepia.vercel.app](https://formify-sepia.vercel.app) → **Try the demo**.

| Dashboard | Analytics |
| --- | --- |
| ![Dashboard with response counts per form](docs/screenshots/dashboard.png) | ![Analytics with metric cards and daily submissions chart](docs/screenshots/analytics.png) |

| Form builder | Public form |
| --- | --- |
| ![Form builder with field palette and live canvas](docs/screenshots/builder.png) | ![Public form with progress steps and numbered questions](docs/screenshots/public-form.png) |

<img src="docs/screenshots/phone-form.png" alt="Public form on a phone" width="260">

## Tech stack

- [Angular 20](https://angular.dev) – standalone components, signals, zoneless change detection
- TypeScript (strict mode) and SCSS
- RxJS for HTTP orchestration
- [Chart.js](https://www.chartjs.org/) for the analytics charts
- Jasmine + Karma for unit tests, [Playwright](https://playwright.dev) for end-to-end tests
- Hosted on Vercel

## Architecture

```
src/
  app/
    app.config.ts          zoneless CD, router (input binding), HttpClient + interceptor
    app.routes.ts          lazy-loaded routes, page titles, guards
    core/                  API_URL injection token, HTTP error -> user message helper
    models/                API contract types (forms, fields, submissions, users)
    services/              AuthService (signal-based session), FormsService, UsersService
    guards/                authGuard, guestGuard, unsavedChangesGuard (functional)
    interceptors/          authInterceptor (bearer token, 401 handling)
    shared/                AlertComponent, DemoButtonComponent, DemoNoticeComponent,
                           DynamicFieldComponent + field control helpers, IconComponent,
                           WordmarkComponent, ToastService
    components/            one folder per page (launch, auth, home, create-form,
                           form-submission, confirmation, analytics, user-profile) and
                           shared/ (ShellComponent layout with HeaderComponent)
  styles.scss              design tokens (CSS custom properties) and shared classes
  environments/            API base URL per build configuration
e2e/                       Playwright specs and the in-memory mock API
```

Key decisions:

- **Signals for state.** Services and components keep their state in `signal`/`computed`;
  templates read signals directly, so every component runs with `OnPush` and the app runs
  without zone.js.
- **Functional, typed building blocks.** `inject()` everywhere, functional guards and
  interceptor, typed reactive forms (`NonNullableFormBuilder`), built-in control flow
  (`@if`, `@for`, `@switch`, `@let`).
- **Route params as inputs.** `withComponentInputBinding()` binds `:id` to `input()`
  properties, so pages react to route changes without subscribing to `ActivatedRoute`.
- **One renderer for dynamic fields.** `DynamicFieldComponent` renders a field for both the
  public form and the read-only dashboard preview; `field-controls.ts` builds the matching
  form controls and converts answers to the string format the API stores.
- **The API contract lives in `services/` and `models/`.** Components never call
  `HttpClient` directly.
- **A small design-token layer.** `src/styles.scss` defines colours, type sizes, spacing,
  radii and shadows as CSS custom properties (light theme by default, dark tokens under
  `html[data-theme='dark']`), plus the shared `.btn`, `.input`, `.option-card`, `.card`,
  `.menu`, `.dialog` and `.empty-state` classes. Component styles only use the tokens.
  Charts read their colours from the same tokens. Inter loads from Google Fonts with a
  system-font fallback; there is no UI kit.
- **One layout for signed-in pages.** The dashboard, analytics and profile render inside
  `ShellComponent` (demo notice, header with navigation and account menu, bottom tab bar
  under 768px). The builder and the public pages have their own focused layouts.

## Getting started

Prerequisites: an LTS release of Node.js supported by Angular 20 (20.19+, 22.12+ or 24) and npm.

```bash
npm install
npm start            # ng serve on http://localhost:4200
```

`ng serve` uses `src/environments/environment.development.ts`, which points at a local API on
`http://localhost:3000/api`. Start the Formify backend locally, or change `apiUrl` in that file.

### API configuration

| Build | File | Setting |
| --- | --- | --- |
| `ng serve` / `ng build -c development` | `src/environments/environment.development.ts` | `apiUrl` |
| `ng build` (production, default) | `src/environments/environment.ts` | `PRODUCTION_API_URL` |

`PRODUCTION_API_URL` is the single place to change the production backend address.

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Development server with live reload |
| `npm run build` | Production build into `dist/frontend/browser` |
| `npm test` | Unit tests in watch mode (Karma) |
| `npm run test:ci` | Unit tests once, in headless Chrome |
| `npm run e2e` | Playwright end-to-end tests |

## Testing

### Unit tests

```bash
npm run test:ci
```

Jasmine specs cover the services (HTTP contract), guards, the auth interceptor, the error
helper, the dynamic-field helpers, the demo button and notice, and the main pages (launch,
login, signup, dashboard, form builder, public form, confirmation, analytics, profile). They use `HttpTestingController`, so no API is needed.
Google Chrome must be installed for the headless runner.

### End-to-end tests

```bash
npx playwright install chromium   # first time only
npm run e2e
```

Playwright starts `ng serve` on port 4300 and intercepts every `**/api/**` request with an
in-memory mock of the API (`e2e/support/mock-api.ts`), so the suite runs without a backend.
It covers the launch page, sign up, log in/out, building a form with several field types,
filling in and submitting the public form, the confirmation page, analytics, editing a form,
preview and share, the "Try the demo" flow (including the locked demo profile and a failed
demo login), an unreachable API and a 320px layout check.

## Demo account

The **Try the demo** button calls `POST /auth/demo`; the backend signs the visitor in to the
shared `demo@formify.app` account, creating it and re-seeding any missing sample form on the
way. The session is stored exactly like a normal login. The account has no usable password,
so there is no demo password in this repository or the UI. While it is in use, the dashboard
header and the profile page show a short "shared demo account" notice, and the profile page
hides the change-email and change-password controls (the API rejects them with `403` anyway).

## Deployment

The app is a static single-page application deployed on Vercel.

- Build command: `npm run build`
- Output directory: `dist/frontend/browser`

Before deploying against a new backend, set `PRODUCTION_API_URL` in
`src/environments/environment.ts` and make sure the backend allows the frontend's origin in
its CORS configuration.

