import { Validators } from '@angular/forms';

/**
 * Angular's email validator accepts addresses without a top-level domain
 * ("name@example"). Respondents and new accounts need a full address, so this
 * also requires a dot in the domain.
 */
export const fullEmail = Validators.pattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
