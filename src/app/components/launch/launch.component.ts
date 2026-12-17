import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DemoButtonComponent } from '../../shared/demo-button/demo-button.component';

@Component({
  selector: 'app-launch',
  imports: [RouterLink, DemoButtonComponent],
  templateUrl: './launch.component.html',
  styleUrl: './launch.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchComponent {}
