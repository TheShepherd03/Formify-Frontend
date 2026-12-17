import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-launch',
  imports: [RouterLink],
  templateUrl: './launch.component.html',
  styleUrl: './launch.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchComponent {}
