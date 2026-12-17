import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DemoButtonComponent } from '../../shared/demo-button/demo-button.component';
import { WordmarkComponent } from '../../shared/wordmark/wordmark.component';

@Component({
  selector: 'app-launch',
  imports: [RouterLink, DemoButtonComponent, WordmarkComponent],
  templateUrl: './launch.component.html',
  styleUrl: './launch.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchComponent {}
