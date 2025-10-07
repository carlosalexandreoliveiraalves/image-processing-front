import { Component, ViewChild, ElementRef, OnDestroy, AfterViewInit } from '@angular/core';

// Imports para os módulos do Angular Material que vamos usar
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-video',
  // Tornando o componente "standalone" e importando os módulos necessários
  standalone: true,
  imports: [
    MatButtonModule,
    MatCardModule,
    MatToolbarModule,
    MatIconModule
  ],
  templateUrl: './video.component.html',
  styleUrls: ['./video.component.scss']
})
export class VideoComponent implements AfterViewInit, OnDestroy {
  @ViewChild('videoElement') videoElement!: ElementRef<HTMLVideoElement>;
  @ViewChild('canvasElement') canvasElement!: ElementRef<HTMLCanvasElement>;

  isCameraOn = false;
  private stream!: MediaStream;
  private animationFrameId?: number;
  readonly videoWidth = 640;
  readonly videoHeight = 480;

  private socket!: WebSocket;
  private offscreenCanvas!: HTMLCanvasElement;
  private isProcessing = false;

  // --- ESTADO UNIFICADO ---
  // Mantém o controle do que está sendo processado
  private activeOperation: {
    type: 'none' | 'local' | 'remote';
    name?: string; // Para filtros locais como 'grayscale', 'threshold'
    remotePayload?: any; // Para operações remotas
  } = { type: 'none' };

  ngAfterViewInit() {
    const video = this.videoElement.nativeElement;
    const canvas = this.canvasElement.nativeElement;
    video.width = this.videoWidth;
    video.height = this.videoHeight;
    canvas.width = this.videoWidth;
    canvas.height = this.videoHeight;

    this.offscreenCanvas = document.createElement('canvas');
    this.offscreenCanvas.width = this.videoWidth;
    this.offscreenCanvas.height = this.videoHeight;
  }

  async toggleCamera() {
    if (this.isCameraOn) {
      this.stopCamera();
    } else {
      await this.startCamera();
    }
  }

  private async startCamera() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: this.videoWidth, height: this.videoHeight }
      });
      this.videoElement.nativeElement.srcObject = this.stream;
      this.videoElement.nativeElement.play();
      this.isCameraOn = true;

      this.setupWebSocket();
      this.startProcessingLoop();
    } catch (err) {
      console.error("Erro ao acessar a câmera: ", err);
    }
  }

  private stopCamera() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
    }
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
    }
    if (this.socket) {
      this.socket.close();
    }
    this.isCameraOn = false;
    const context = this.canvasElement.nativeElement.getContext('2d');
    context?.clearRect(0, 0, this.videoWidth, this.videoHeight);
  }

  private setupWebSocket() {
    this.socket = new WebSocket('ws://localhost:8765');

    this.socket.onopen = () => console.log('Conexão WebSocket estabelecida.');
    this.socket.onclose = () => console.log('Conexão WebSocket fechada.');
    this.socket.onerror = (error) => console.error('Erro no WebSocket:', error);

    // ✅ CORREÇÃO: Apenas UM local para o 'onmessage'.
    // Esta função agora é genérica: ela simplesmente recebe QUALQUER imagem
    // processada pelo backend e a desenha, sem se preocupar com qual filtro foi.
    this.socket.onmessage = (event) => {
      const image = new Image();
      image.src = 'data:image/jpeg;base64,' + event.data;
      image.onload = () => {
        const context = this.canvasElement.nativeElement.getContext('2d');
        context?.drawImage(image, 0, 0, this.videoWidth, this.videoHeight);
        this.isProcessing = false; // Libera o envio do próximo frame
      };
    };
  }

  // --- MÉTODOS DE CONTROLE UNIFICADOS ---

  // Para filtros processados no back-end (Python)
  setRemoteOperation(operationName: string, params: any = {}) {
    this.activeOperation = {
      type: 'remote',
      remotePayload: {
        operation: operationName,
        params: params
      }
    };
    console.log(`Operação remota definida: ${operationName}`, params);
  }

  // Para filtros processados no front-end (TypeScript)
  setLocalFilter(filterName: string) {
    this.activeOperation = {
      type: 'local',
      name: filterName
    };
    console.log(`Filtro local definido: ${filterName}`);
  }

  // Para limpar qualquer filtro/operação
  clearOperation() {
    this.activeOperation = { type: 'none' };
    console.log('Operações limpas.');
  }

  // --- LOOP DE PROCESSAMENTO PRINCIPAL ---

  private startProcessingLoop() {
    const video = this.videoElement.nativeElement;
    const canvas = this.canvasElement.nativeElement;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const offscreenContext = this.offscreenCanvas.getContext('2d');

    if (!context || !offscreenContext) return;

    const processFrame = () => {
      if (!this.isCameraOn) return;

      switch (this.activeOperation.type) {
        // ✅ CASO 1: Processamento Remoto
        case 'remote':
          if (this.socket?.readyState === WebSocket.OPEN && !this.isProcessing) {
            this.isProcessing = true;
            offscreenContext.drawImage(video, 0, 0, this.videoWidth, this.videoHeight);
            const frameData = this.offscreenCanvas.toDataURL('image/jpeg', 0.8);

            const payload = { ...this.activeOperation.remotePayload, image: frameData };
            this.socket.send(JSON.stringify(payload));
          }
          break;

        // ✅ CASO 2: Processamento Local
        case 'local':
          context.drawImage(video, 0, 0, this.videoWidth, this.videoHeight);
          let imageData = context.getImageData(0, 0, this.videoWidth, this.videoHeight);

          switch (this.activeOperation.name) {
            case 'grayscale':
              this.applyGrayscale(imageData);
              break;
            case 'threshold':
              this.applyThreshold(imageData, 128);
              break;
            // Adicione outros filtros locais aqui
          }
          context.putImageData(imageData, 0, 0);
          break;

        // ✅ CASO 3: Sem processamento (apenas exibe o vídeo original)
        case 'none':
        default:
          context.drawImage(video, 0, 0, this.videoWidth, this.videoHeight);
          break;
      }

      this.animationFrameId = requestAnimationFrame(processFrame);
    };

    processFrame();
  }

  // --- Funções de Processamento de Imagem Locais (sem alterações) ---
  private applyGrayscale(data: ImageData) { /* ...código original... */ }
  private applyThreshold(data: ImageData, threshold: number) { /* ...código original... */ }
  // ...

  ngOnDestroy() {
    this.stopCamera();
  }
}