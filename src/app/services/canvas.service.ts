import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class CanvasService {

  getRefikPalette(): string[] {
    // Curated warm/cool spectrum reminiscent of data-sculpted light walls.
    return ['#f2e9e4', '#f7d8ba', '#f9a03f', '#ff4d6d', '#7bdff2', '#0091ad'];
  }

}
