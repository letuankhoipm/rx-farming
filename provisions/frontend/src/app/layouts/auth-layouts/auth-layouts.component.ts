import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';

@Component({
    selector: 'app-auth-layouts',
    templateUrl: './auth-layouts.component.html',
    styleUrls: ['./auth-layouts.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class AuthLayoutsComponent implements OnInit {

  constructor() { }

  ngOnInit(): void {
  }

}
