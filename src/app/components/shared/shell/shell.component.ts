import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DemoNoticeComponent } from '../../../shared/demo-notice/demo-notice.component';
import { IconComponent } from '../../../shared/icon/icon.component';
import { ToastComponent } from '../../../shared/toast/toast.component';
import { HeaderComponent } from '../header/header.component';

/**
 * Layout for the signed-in pages (forms, analytics, profile): demo notice,
 * header, the page itself, and a bottom tab bar on phones.
 */
@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    HeaderComponent,
    DemoNoticeComponent,
    IconComponent,
    ToastComponent,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {}
