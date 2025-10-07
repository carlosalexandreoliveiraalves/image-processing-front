import { AfterViewInit, Component, ElementRef, OnDestroy, signal, ViewChild } from '@angular/core';
import { MatGridListModule } from '@angular/material/grid-list';
import { MatIconModule } from '@angular/material/icon';
import { MatDividerModule } from '@angular/material/divider';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatListModule } from '@angular/material/list';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatRadioModule } from '@angular/material/radio';
import { FormsModule } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';


@Component({
  selector: 'app-dashboard',
  imports: [FormsModule, MatCheckboxModule, MatRadioModule, MatExpansionModule, MatListModule, MatCardModule, MatGridListModule, MatButtonModule, MatDividerModule, MatIconModule],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent implements AfterViewInit, OnDestroy {


  @ViewChild('videoElement') videoElement!: ElementRef<HTMLVideoElement>;
  @ViewChild('canvasElement') canvasElement!: ElementRef<HTMLCanvasElement>;

  public morphParams = {
    dilate: { kernelSize: 5, iterations: 1 },
    erode: { kernelSize: 5, iterations: 1 },
    open: { kernelSize: 5, iterations: 1 },
    close: { kernelSize: 5, iterations: 1 },
    grad: { kernelSize: 5, iterations: 1 },
    tophat: { kernelSize: 9, iterations: 1 }, // Ex: Tophat/Blackhat podem ter kernels maiores
    blackhat: { kernelSize: 9, iterations: 1 }
  };

  public binarizationParams = {
    threshold: {
      thresh_val: 127,
      max_val: 255
    }
  };


  readonly panelOpenState = signal(false);

  isCameraOn = false;
  private stream!: MediaStream;
  private animationFrameId?: number;
  readonly videoWidth = 640;
  readonly videoHeight = 480;


  private socket!: WebSocket;
  private offscreenCanvas!: HTMLCanvasElement;
  private isProcessing = false;

  public activeOperations = {
    // Para mudar cor
    grayscale: false,
    hsv: false,
    // Para aplicar filtros
    gaussian_blur: false,
    median_blur: false,
    // Para detectar bordas
    canny: false,
    sobel: false,
    // Para binarizar
    threshold: false,
    threshold_inv: false,
    threshold_trunc: false,
    threshold_tozero: false,
    threshold_tozero_inv: false,

    // Para aplicar a morfologia matemática
    dilate: false,
    erode: false,
    open: false,
    close: false,
    grad: false,
    tophat: false,
    blackhat: false,
  };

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

  ngOnDestroy() {
    this.stopCamera();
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

  clearOperation() {
    this.activeOperation = { type: 'none' };
    console.log('Operações limpas.');
  }

  private setupWebSocket() {
    this.socket = new WebSocket('ws://localhost:8765');
    this.socket.onopen = () => console.log('Conexão WebSocket estabelecida.');
    this.socket.onclose = () => console.log('Conexão WebSocket fechada.');
    this.socket.onerror = (error) => console.error('Erro no WebSocket:', error);

    this.socket.onmessage = (event) => {
      const image = new Image();
      image.src = 'data:image/jpeg;base64,' + event.data;
      image.onload = () => {
        const context = this.canvasElement.nativeElement.getContext('2d');
        context?.drawImage(image, 0, 0, this.videoWidth, this.videoHeight);
        this.isProcessing = false;
      };
    };
  }

  private startProcessingLoop() {
    const video = this.videoElement.nativeElement;
    const canvas = this.canvasElement.nativeElement;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const offscreenContext = this.offscreenCanvas.getContext('2d');

    if (!context || !offscreenContext) return;

    const processFrame = () => {
      if (!this.isCameraOn) return;

      switch (this.activeOperation.type) {
        case 'remote':
          if (this.socket?.readyState === WebSocket.OPEN && !this.isProcessing) {
            this.isProcessing = true;
            offscreenContext.drawImage(video, 0, 0, this.videoWidth, this.videoHeight);
            const frameData = this.offscreenCanvas.toDataURL('image/jpeg', 0.8);
            const payload = { ...this.activeOperation.remotePayload, image: frameData };
            this.socket.send(JSON.stringify(payload));
          }
          break;
        case 'none':
        default:
          context.drawImage(video, 0, 0, this.videoWidth, this.videoHeight);
          break;
      }
      this.animationFrameId = requestAnimationFrame(processFrame);
    };
    processFrame();
  }





  public applyOperations(): void {
    const pipeline: any[] = [];

    // A ORDEM DESTES 'IF's DETERMINA A ORDEM EM QUE OS FILTROS SERÃO APLICADOS!
    // É uma boa prática aplicar filtros de desfoque primeiro.

    // 1. Filtros de Suavização
    if (this.activeOperations.gaussian_blur) {
      pipeline.push({ operation: 'gaussian_blur', params: { ksize: 15 } });
    }
    if (this.activeOperations.median_blur) {
      pipeline.push({ operation: 'median_blur', params: { ksize: 5 } });
    }

    // 2. Conversão de Cor (geralmente apenas uma é aplicada, o backend deve tratar isso)
    if (this.activeOperations.grayscale) {
      pipeline.push({ operation: 'grayscale', params: {} });
    }
    if (this.activeOperations.hsv) {
      pipeline.push({ operation: 'hsv', params: {} });
    }

    // 3. Binarização
    if (this.activeOperations.threshold) {
      pipeline.push({
        operation: 'threshold',
        params: {
          thresh_val: this.binarizationParams.threshold.thresh_val,
          max_val: this.binarizationParams.threshold.max_val
        }
      });
    }
    if (this.activeOperations.threshold_inv) { // CORRIGIDO
      pipeline.push({
        operation: 'threshold_inv',
        params: {
          thresh_val: this.binarizationParams.threshold.thresh_val,
          max_val: this.binarizationParams.threshold.max_val
        }
      });
    }
    if (this.activeOperations.threshold_trunc) { // CORRIGIDO
      pipeline.push({
        operation: 'threshold_trunc',
        params: {
          thresh_val: this.binarizationParams.threshold.thresh_val,
          max_val: this.binarizationParams.threshold.max_val
        }
      });
    }
    if (this.activeOperations.threshold_tozero) { // CORRIGIDO
      pipeline.push({
        operation: 'threshold_tozero',
        params: {
          thresh_val: this.binarizationParams.threshold.thresh_val,
          max_val: this.binarizationParams.threshold.max_val
        }
      });
    }
    if (this.activeOperations.threshold_tozero_inv) { // CORRIGIDO
      pipeline.push({
        operation: 'threshold_tozero_inv',
        params: {
          thresh_val: this.binarizationParams.threshold.thresh_val,
          max_val: this.binarizationParams.threshold.max_val
        }
      });
    }

    // 4. Detecção de Borda
    if (this.activeOperations.canny) {
      pipeline.push({ operation: 'canny', params: { threshold1: 50, threshold2: 150 } });
    }
    if (this.activeOperations.sobel) {
      pipeline.push({ operation: 'sobel', params: {} });
    }

    // 5. Morfologia (geralmente aplicada por último)
    if (this.activeOperations.dilate) {
      pipeline.push({
        operation: 'dilate',
        params: {
          kernel_size: this.morphParams.dilate.kernelSize,
          iterations: this.morphParams.dilate.iterations
        }
      });
    }
    if (this.activeOperations.erode) {
      pipeline.push({
        operation: 'erode',
        params: {
          kernel_size: this.morphParams.erode.kernelSize,
          iterations: this.morphParams.erode.iterations
        }
      });
    }
    if (this.activeOperations.open) {
      pipeline.push({ operation: 'open', params: { kernel_size: this.morphParams.open.kernelSize } });
    }
    if (this.activeOperations.close) {
      pipeline.push({ operation: 'close', params: { kernel_size: this.morphParams.close.kernelSize } });
    }
    if (this.activeOperations.grad) {
      pipeline.push({ operation: 'grad', params: { kernel_size: this.morphParams.grad.kernelSize } });
    }
    if (this.activeOperations.tophat) {
      pipeline.push({ operation: 'tophat', params: { kernel_size: this.morphParams.tophat.kernelSize } });
    }
    if (this.activeOperations.blackhat) {
      pipeline.push({ operation: 'blackhat', params: { kernel_size: this.morphParams.blackhat.kernelSize } });
    }

    if (pipeline.length > 0) {
      this.setRemotePipeline(pipeline);
    } else {
      this.clearOperation();
    }
  }

  public setRemotePipeline(pipeline: any[]): void {
    this.activeOperation = {
      type: 'remote',
      remotePayload: {
        // A chave aqui é 'pipeline', que o seu backend Python irá procurar
        pipeline: pipeline
      }
    };
    console.log('Enviando pipeline para o backend:', pipeline);
  }


  // especifico para cor. Não dá para aplicar o gray e HSV
  public selectedColorConversion: string = 'none';

  // Adicione a função de evento
  public onColorConversionChange(): void {
    // 1. Limpa as seleções de cor anteriores no objeto principal
    this.activeOperations.grayscale = false;
    this.activeOperations.hsv = false;

    // 2. Verifica explicitamente o valor da string
    if (this.selectedColorConversion === 'grayscale') {
      // Se for 'grayscale', ativa a propriedade correta. 100% seguro para o TypeScript.
      this.activeOperations.grayscale = true;
    } else if (this.selectedColorConversion === 'hsv') {
      // Se for 'hsv', ativa a propriedade correta.
      this.activeOperations.hsv = true;
    }
    // Se for 'none', nenhuma propriedade é ativada, o que está correto.

    // 3. Chama a função principal que monta o pipeline com o estado atualizado
    this.applyOperations();
  }

  // APENAS PARA A MORFOLOGIA

  public onSliderChange(
    operation: keyof typeof this.morphParams,
    param: 'kernelSize' | 'iterations',
    event: Event
  ): void {
    const inputElement = event.target as HTMLInputElement;
    const value = Number(inputElement.value);

    if (this.morphParams[operation] && (param in this.morphParams[operation])) {
      (this.morphParams[operation] as any)[param] = value;
    }
  }

  // APENAS PARA A BINARIZAÇÃO

  public onBinarizationSliderChange(
    param: 'thresh_val' | 'max_val',
    event: Event
  ): void {
    const inputElement = event.target as HTMLInputElement;
    const value = Number(inputElement.value);

    // Atualiza o valor diretamente no objeto binarizationParams
    if (param === 'thresh_val') {
      this.binarizationParams.threshold.thresh_val = value;
    } else if (param === 'max_val') {
      this.binarizationParams.threshold.max_val = value;
    }
  }



}
