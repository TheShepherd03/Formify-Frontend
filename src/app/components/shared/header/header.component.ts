import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthService } from '../../../services/auth.service';

/** Account actions shown in the dashboard header. */
@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeaderComponent {
  private readonly auth = inject(AuthService);

  protected readonly isLoggedIn = this.auth.isAuthenticated;
  protected readonly user = this.auth.currentUser;

  protected logout(): void {
    this.auth.logout();
  }
}
