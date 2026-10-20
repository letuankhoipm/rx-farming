import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';

@Component({
    selector: 'app-pond',
    templateUrl: './pond.component.html',
    styleUrls: ['./pond.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class PondComponent implements OnInit {

  constructor() { }

  ngOnInit(): void {
  }

}
