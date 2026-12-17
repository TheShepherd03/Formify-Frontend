import { Page, Request, Route } from '@playwright/test';

/**
 * In-memory stand-in for the Formify REST API, wired in with
 * `page.route('**\/api/**')`. It follows the same contract as the real
 * backend: {form, fields} payloads, {submission, responses} for a single
 * submission, JWT bearer auth on the owner endpoints.
 */

export interface MockUser {
  id: string;
  email: string;
  password: string;
  name?: string;
  created_at: string;
}

export interface MockForm {
  id: string;
  name: string;
  description: string;
  created_at: string;
  user_id: string;
}

export interface MockField {
  id: string;
  form_id: string;
  label: string;
  field_type: string;
  required: boolean;
  options: string | null;
  order_number: number;
  placeholder?: string;
}

export interface MockSubmission {
  id: string;
  form_id: string;
  submitted_at: string;
}

export interface MockResponse {
  id: string;
  submission_id: string;
  field_id: string;
  response: string;
}

type Json = object | null;

export const DEMO_EMAIL = 'demo@formify.app';
const DAY_MS = 24 * 60 * 60 * 1000;

export class MockApi {
  users: MockUser[] = [];
  forms: MockForm[] = [];
  fields: MockField[] = [];
  submissions: MockSubmission[] = [];
  responses: MockResponse[] = [];
  /** Every request the app made, for assertions. */
  readonly calls: { method: string; path: string; body: unknown }[] = [];

  private nextId = 1;

  id(prefix: string): string {
    return `${prefix}-${this.nextId++}`;
  }

  addUser(email: string, password: string): MockUser {
    const user = { id: this.id('user'), email, password, created_at: '2026-01-02T09:00:00.000Z' };
    this.users.push(user);
    return user;
  }

  addForm(
    owner: MockUser,
    name: string,
    fields: Omit<MockField, 'id' | 'form_id' | 'order_number'>[],
    description = '',
  ): MockForm {
    const form = {
      id: this.id('form'),
      name,
      description,
      created_at: '2026-02-01T10:00:00.000Z',
      user_id: owner.id,
    };
    this.forms.push(form);
    fields.forEach((field, index) =>
      this.fields.push({ ...field, id: this.id('field'), form_id: form.id, order_number: index + 1 }),
    );
    return form;
  }

  addSubmission(form: MockForm, answers: Record<string, string>, submittedAt = new Date()): MockSubmission {
    const submission = { id: this.id('sub'), form_id: form.id, submitted_at: submittedAt.toISOString() };
    this.submissions.push(submission);
    for (const [fieldId, response] of Object.entries(answers)) {
      this.responses.push({ id: this.id('resp'), submission_id: submission.id, field_id: fieldId, response });
    }
    return submission;
  }

  /**
   * Mirrors POST /auth/demo: one shared demo user (with a random password
   * nobody knows) whose sample form is re-created when it has been deleted.
   */
  ensureDemoAccount(): MockUser {
    const demo =
      this.users.find((u) => u.email === DEMO_EMAIL) ?? this.addUser(DEMO_EMAIL, crypto.randomUUID());
    if (!this.forms.some((f) => f.user_id === demo.id && f.name === 'Customer Feedback')) {
      const form = this.addForm(
        demo,
        'Customer Feedback',
        [
          { label: 'Full name', field_type: 'text', required: true, options: null },
          { label: 'Email', field_type: 'email', required: true, options: null },
          {
            label: 'Overall satisfaction',
            field_type: 'radio',
            required: true,
            options: 'Very satisfied,Satisfied,Neutral,Dissatisfied',
          },
        ],
        'Help us improve Formify.',
      );
      const [name, email, satisfaction] = this.fieldsOf(form.id).map((f) => f.id);
      const now = Date.now();
      [
        ['Amara Okafor', 'Very satisfied'],
        ['Liam Chen', 'Satisfied'],
        ['Sofia Rossi', 'Neutral'],
      ].forEach(([person, answer], index) =>
        this.addSubmission(
          form,
          { [name]: person, [email]: `${person.split(' ')[0].toLowerCase()}@example.com`, [satisfaction]: answer },
          new Date(now - (index + 1) * DAY_MS),
        ),
      );
    }
    return demo;
  }

  fieldsOf(formId: string): MockField[] {
    return this.fields
      .filter((field) => field.form_id === formId)
      .sort((a, b) => a.order_number - b.order_number);
  }

  async install(page: Page): Promise<void> {
    await page.route('**/api/**', (route) => this.handle(route));
  }

  private async handle(route: Route): Promise<void> {
    const request = route.request();
    const origin = request.headers()['origin'] ?? '*';
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Credentials': 'true',
    };

    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }

    const url = new URL(request.url());
    const path = url.pathname.replace(/^.*?\/api/, '');
    const body = this.parseBody(request);
    this.calls.push({ method: request.method(), path, body });

    const [status, payload] = this.dispatch(request.method(), path, body, this.currentUser(request));
    await route.fulfill({
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
      body: status === 204 ? '' : JSON.stringify(payload),
    });
  }

  private parseBody(request: Request): Record<string, unknown> {
    try {
      return (request.postDataJSON() as Record<string, unknown>) ?? {};
    } catch {
      return {};
    }
  }

  private currentUser(request: Request): MockUser | undefined {
    const header = request.headers()['authorization'] ?? '';
    const token = header.replace(/^Bearer\s+/i, '');
    return this.users.find((user) => `token-${user.id}` === token);
  }

  private formWithFields(form: MockForm) {
    return { form, fields: this.fieldsOf(form.id) };
  }

  private dispatch(
    method: string,
    path: string,
    body: Record<string, unknown>,
    user: MockUser | undefined,
  ): [number, Json] {
    const unauthorized: [number, Json] = [401, { message: 'Unauthorized', statusCode: 401 }];
    const notFound: [number, Json] = [404, { message: 'Not found', statusCode: 404 }];
    let m: RegExpMatchArray | null;

    // ---- auth ----
    if (method === 'POST' && path === '/auth/signup') {
      const email = String(body['email'] ?? '');
      if (this.users.some((u) => u.email === email)) {
        return [400, { message: 'User with this email already exists' }];
      }
      const created = this.addUser(email, String(body['password'] ?? ''));
      return [201, { token: `token-${created.id}`, user: { email }, message: 'User registered successfully' }];
    }
    if (method === 'POST' && path === '/auth/login') {
      const found = this.users.find((u) => u.email === body['email'] && u.password === body['password']);
      return found
        ? [200, { token: `token-${found.id}`, user: { email: found.email }, message: 'Login successful' }]
        : [401, { message: 'Invalid credentials', statusCode: 401 }];
    }

    if (method === 'POST' && path === '/auth/demo') {
      const demo = this.ensureDemoAccount();
      return [200, { token: `token-${demo.id}`, user: { email: demo.email }, message: 'Demo login successful' }];
    }

    // ---- public endpoints ----
    if (method === 'GET' && (m = path.match(/^\/forms\/submissions\/([^/]+)$/))) {
      const submission = this.submissions.find((s) => s.id === m![1]);
      if (!submission) return notFound;
      const responses = this.responses
        .filter((r) => r.submission_id === submission.id)
        .map((r) => ({ ...r, form_fields: this.fields.find((f) => f.id === r.field_id) }));
      return [200, { submission, responses }];
    }
    if (method === 'GET' && (m = path.match(/^\/forms\/([^/]+)\/public$/))) {
      const form = this.forms.find((f) => f.id === m![1]);
      return form ? [200, this.formWithFields(form)] : notFound;
    }
    if (method === 'POST' && (m = path.match(/^\/forms\/([^/]+)\/submit$/))) {
      const form = this.forms.find((f) => f.id === m![1]);
      if (!form) return notFound;
      const responses = (body['responses'] as { field_id: string; response: string }[]) ?? [];
      if (responses.length === 0) return [400, { message: 'No valid responses provided in submission' }];
      const answers = Object.fromEntries(responses.map((r) => [r.field_id, r.response]));
      return [201, this.addSubmission(form, answers)];
    }

    // ---- everything below needs a signed-in owner ----
    if (!user) return unauthorized;

    const isDemo = user.email === DEMO_EMAIL;
    if (isDemo && ((method === 'PUT' && path === '/users/profile') || path === '/users/change-password')) {
      return [403, { message: 'The shared demo account cannot change its email or password.', statusCode: 403 }];
    }

    if (path === '/users/profile') {
      if (method === 'GET') return [200, { id: user.id, email: user.email, name: user.name, created_at: user.created_at }];
      if (method === 'PUT') {
        user.email = String(body['email'] ?? user.email);
        user.name = body['name'] as string | undefined;
        return [200, { id: user.id, email: user.email, name: user.name, created_at: user.created_at }];
      }
    }
    if (method === 'POST' && path === '/users/change-password') {
      if (body['currentPassword'] !== user.password) return [401, { message: 'Current password is incorrect' }];
      user.password = String(body['newPassword']);
      return [200, { message: 'Password updated successfully' }];
    }

    if (path === '/forms') {
      if (method === 'GET') {
        // Like the real API: newest first, with each form's response count and latest response time.
        return [
          200,
          this.forms
            .filter((f) => f.user_id === user.id)
            .reverse()
            .map((f) => {
              const times = this.submissions.filter((s) => s.form_id === f.id).map((s) => s.submitted_at).sort();
              return { ...f, response_count: times.length, last_response_at: times[times.length - 1] ?? null };
            }),
        ];
      }
      if (method === 'POST') {
        const fields = (body['fields'] as Omit<MockField, 'id' | 'form_id'>[]) ?? [];
        const form = this.addForm(
          user,
          String(body['name']),
          fields.map(({ order_number: _order, ...rest }) => ({ ...rest, options: rest.options ?? null })),
          String(body['description'] ?? ''),
        );
        return [201, this.formWithFields(form)];
      }
    }

    m = path.match(/^\/forms\/([^/]+)(\/.*)?$/);
    if (!m) return notFound;
    const form = this.forms.find((f) => f.id === m![1] && f.user_id === user.id);
    if (!form) return notFound;
    const rest = m[2] ?? '';

    if (rest === '' && method === 'GET') return [200, form];
    if (rest === '' && method === 'PATCH') {
      Object.assign(form, { name: body['name'] ?? form.name, description: body['description'] ?? form.description });
      return [200, form];
    }
    if (rest === '' && method === 'DELETE') {
      this.forms = this.forms.filter((f) => f.id !== form.id);
      return [204, null];
    }
    if (rest === '/with-fields' && method === 'GET') return [200, this.formWithFields(form)];
    if (rest === '/submissions' && method === 'GET') {
      return [200, this.submissions.filter((s) => s.form_id === form.id)];
    }
    if (rest === '/fields' && method === 'GET') return [200, this.fieldsOf(form.id)];
    if (rest === '/fields' && method === 'POST') {
      const field = { ...(body as unknown as MockField), id: this.id('field'), form_id: form.id };
      this.fields.push(field);
      return [201, field];
    }
    if ((m = rest.match(/^\/fields\/([^/]+)$/)) && method === 'DELETE') {
      this.fields = this.fields.filter((f) => f.id !== m![1]);
      return [204, null];
    }
    return notFound;
  }
}

/** Seeds localStorage so the app starts signed in as `user`. */
export async function signInAs(page: Page, user: MockUser): Promise<void> {
  await page.addInitScript(
    ({ token, email }) => {
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify({ email }));
    },
    { token: `token-${user.id}`, email: user.email },
  );
}
