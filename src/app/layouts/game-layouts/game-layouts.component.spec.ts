import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GameLayoutsComponent } from './game-layouts.component';

describe('GameLayoutsComponent', () => {
  let component: GameLayoutsComponent;
  let fixture: ComponentFixture<GameLayoutsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ GameLayoutsComponent ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(GameLayoutsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
