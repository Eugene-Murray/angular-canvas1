import {
  AfterViewInit,
  Component,
  ElementRef,
  inject,
  OnDestroy,
  ViewChild,
} from '@angular/core';
import { CanvasService } from '../../services/canvas.service';

@Component({
  selector: 'app-canvas',
  standalone: true,
  imports: [],
  templateUrl: './canvas.html',
  styleUrls: ['./canvas.scss'],
})
export class Canvas implements AfterViewInit, OnDestroy {
  @ViewChild('canvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('canvasRefikAnadol', { static: true }) canvasRefikAnadol!: ElementRef<HTMLCanvasElement>;

  private ctx!: CanvasRenderingContext2D;
  private refikCtx!: CanvasRenderingContext2D;
  private animationId: number | null = null;
  private lastTime = 0;
  private directionIndex = 0;

  private readonly size = 40;
  private readonly speed = 150;
  private readonly canvasSize = 320;
  private readonly refikCanvasSize = 480;
  private readonly refikParticleCount = 420;
  private readonly directions: Array<'right' | 'down' | 'left' | 'up'> = [
    'right',
    'down',
    'left',
    'up',
  ];

  private position = { x: 0, y: 0 };
  private refikParticles: Array<{
    x: number;
    y: number;
    hue: number;
  }> = [];

  private audioAmp = 0;
  private dataSignal = 0.2;
  private audioContext?: AudioContext;
  private audioAnalyser?: AnalyserNode;
  private audioBins?: Uint8Array;
  private dataInterval?: number;

  private canvasService = inject(CanvasService);

  ngAfterViewInit(): void {
    this.setupSquareCanvas();
    this.setupRefikCanvas();
    this.startAudioReactive();
    this.startDataSignal();
    this.animationId = requestAnimationFrame(this.animate);
  }

  ngOnDestroy(): void {
    if (this.animationId !== null) {
      cancelAnimationFrame(this.animationId);
    }
    if (this.dataInterval) {
      clearInterval(this.dataInterval);
    }
    this.audioContext?.close().catch(() => undefined);
  }

  private resetPosition(): void {
    this.position = { x: 0, y: 0 };
    this.directionIndex = 0;
    this.lastTime = 0;
  }

  private animate = (timestamp: number): void => {
    if (!this.lastTime) {
      this.lastTime = timestamp;
    }

    const deltaSeconds = (timestamp - this.lastTime) / 1000;
    this.lastTime = timestamp;

    this.sampleAudio();
    this.step(deltaSeconds);
    this.draw();

    if (this.refikCtx) {
      this.stepRefik(deltaSeconds);
      this.drawRefik();
    }

    this.animationId = requestAnimationFrame(this.animate);
  };

  private step(deltaSeconds: number): void {
    const distance = this.speed * deltaSeconds;
    const maxX = this.canvasSize - this.size;
    const maxY = this.canvasSize - this.size;
    const direction = this.directions[this.directionIndex];

    switch (direction) {
      case 'right':
        this.position.x += distance;
        if (this.position.x >= maxX) {
          this.position.x = maxX;
          this.advanceDirection();
        }
        break;
      case 'down':
        this.position.y += distance;
        if (this.position.y >= maxY) {
          this.position.y = maxY;
          this.advanceDirection();
        }
        break;
      case 'left':
        this.position.x -= distance;
        if (this.position.x <= 0) {
          this.position.x = 0;
          this.advanceDirection();
        }
        break;
      case 'up':
        this.position.y -= distance;
        if (this.position.y <= 0) {
          this.position.y = 0;
          this.advanceDirection();
        }
        break;
    }
  }

  private advanceDirection(): void {
    this.directionIndex = (this.directionIndex + 1) % this.directions.length;
  }

  private draw(): void {
    this.ctx.clearRect(0, 0, this.canvasSize, this.canvasSize);
    this.ctx.fillStyle = '#e53935';
    this.ctx.fillRect(this.position.x, this.position.y, this.size, this.size);
  }

  private setupSquareCanvas(): void {
    const canvas = this.canvasRef.nativeElement;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = this.canvasSize * dpr;
    canvas.height = this.canvasSize * dpr;
    canvas.style.width = `${this.canvasSize}px`;
    canvas.style.height = `${this.canvasSize}px`;

    const context = canvas.getContext('2d');
    if (!context) {
      return;
    }

    this.ctx = context;
    this.ctx.scale(dpr, dpr);
    this.resetPosition();
  }

  private setupRefikCanvas(): void {
    const canvas = this.canvasRefikAnadol?.nativeElement;
    if (!canvas) {
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    canvas.width = this.refikCanvasSize * dpr;
    canvas.height = this.refikCanvasSize * dpr;
    canvas.style.width = `${this.refikCanvasSize}px`;
    canvas.style.height = `${this.refikCanvasSize}px`;

    const context = canvas.getContext('2d');
    if (!context) {
      return;
    }

    this.refikCtx = context;
    this.refikCtx.scale(dpr, dpr);
    this.refikCtx.globalCompositeOperation = 'lighter';
    this.seedRefikParticles();
  }

  private seedRefikParticles(): void {
    const palette = this.canvasService.getRefikPalette();
    this.refikParticles = Array.from({ length: this.refikParticleCount }, () => ({
      x: Math.random() * this.refikCanvasSize,
      y: Math.random() * this.refikCanvasSize,
      hue: Math.random() * palette.length,
    }));
  }

  private stepRefik(deltaSeconds: number): void {
    const palette = this.canvasService.getRefikPalette();
    const t = performance.now() * 0.00035;
    const speed = 90 * (0.8 + this.audioAmp * 0.8);

    for (const p of this.refikParticles) {
      const angle = Math.sin((p.y * 0.02) + t * 2.0) + Math.cos((p.x * 0.015) - t * 1.7);
      const vx = Math.cos(angle) * speed * deltaSeconds;
      const vy = Math.sin(angle) * speed * deltaSeconds;
      p.x += vx;
      p.y += vy;

      if (p.x < 0) p.x += this.refikCanvasSize;
      if (p.x > this.refikCanvasSize) p.x -= this.refikCanvasSize;
      if (p.y < 0) p.y += this.refikCanvasSize;
      if (p.y > this.refikCanvasSize) p.y -= this.refikCanvasSize;

      p.hue = (p.hue + 0.015) % palette.length;
    }
  }

  private drawRefik(): void {
    const ctx = this.refikCtx;
    const palette = this.canvasService.getRefikPalette();

    // Fade gently to create trails.
    ctx.fillStyle = 'rgba(6, 6, 10, 0.06)';
    ctx.fillRect(0, 0, this.refikCanvasSize, this.refikCanvasSize);

    for (const p of this.refikParticles) {
      const colorIndex = Math.floor(p.hue) % palette.length;
      const base = palette[colorIndex];
      const hueShift = (this.dataSignal * 120 + this.audioAmp * 80) % 360;
      ctx.fillStyle = this.shiftHue(base, hueShift, 0.75 + this.audioAmp * 0.2);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private startAudioReactive(): void {
    if (!navigator.mediaDevices?.getUserMedia) {
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
      const ac = new AudioContext();
      const src = ac.createMediaStreamSource(stream);
      const analyser = ac.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);
      this.audioContext = ac;
      this.audioAnalyser = analyser;
      this.audioBins = new Uint8Array(analyser.frequencyBinCount);
    }).catch(() => {
      // Mic denied; stay silent-reactive.
    });
  }

  private sampleAudio(): void {
    if (!this.audioAnalyser || !this.audioBins) {
      return;
    }
    this.audioAnalyser.getByteFrequencyData(this.audioBins);
    const sum = this.audioBins.reduce((a, b) => a + b, 0);
    const avg = sum / this.audioBins.length;
    this.audioAmp = Math.min(1, avg / 255);
  }

  private startDataSignal(): void {
    const fetchWeather = async () => {
      try {
        const res = await fetch('https://api.open-meteo.com/v1/forecast?latitude=40.71&longitude=-74.01&current_weather=true');
        const json = await res.json();
        const temp = json?.current_weather?.temperature;
        if (typeof temp === 'number') {
          // Map a plausible -10..40C range to 0..1.
          const norm = Math.max(0, Math.min(1, (temp + 10) / 50));
          this.dataSignal = norm;
        }
      } catch {
        // Keep prior value on failure.
      }
    };

    fetchWeather();
    this.dataInterval = window.setInterval(fetchWeather, 5000);
  }

  private shiftHue(hex: string, degrees: number, alpha = 1): string {
    const clampedAlpha = Math.max(0, Math.min(1, alpha));
    const [r, g, b] = this.hexToRgb(hex);
    const [h, s, l] = this.rgbToHsl(r, g, b);
    const h2 = (h * 360 + degrees) % 360;
    const [r2, g2, b2] = this.hslToRgb(h2 / 360, s, l);
    return `rgba(${r2}, ${g2}, ${b2}, ${clampedAlpha})`;
  }

  private hexToRgb(hex: string): [number, number, number] {
    const parsed = hex.replace('#', '');
    const bigint = parseInt(parsed.length === 3 ? parsed.split('').map(c => c + c).join('') : parsed, 16);
    return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
  }

  private rgbToHsl(r: number, g: number, b: number): [number, number, number] {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h /= 6;
    }
    return [h, s, l];
  }

  private hslToRgb(h: number, s: number, l: number): [number, number, number] {
    let r: number, g: number, b: number;
    if (s === 0) {
      r = g = b = l; // achromatic
    } else {
      const hue2rgb = (p: number, q: number, t: number) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
      };
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1 / 3);
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }

}
