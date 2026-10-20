import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';

@Component({
    selector: 'app-game-layouts',
    templateUrl: './game-layouts.component.html',
    styleUrls: ['./game-layouts.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class GameLayoutsComponent implements OnInit {

  constructor() { }

  ngOnInit(): void {
  }

}
