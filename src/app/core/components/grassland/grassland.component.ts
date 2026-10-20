import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';

@Component({
    selector: 'app-grassland',
    templateUrl: './grassland.component.html',
    styleUrls: ['./grassland.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class GrasslandComponent implements OnInit {

  constructor() { }

  ngOnInit(): void {
  }

}
