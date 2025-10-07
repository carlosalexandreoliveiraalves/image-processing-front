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
import { FilterComponent } from "../../components/filter/filter.component";
import { BorderComponent } from "../../components/border/border.component";
import { ThreshComponent } from "../../components/thresh/thresh.component";
import { MorphComponent } from "../../components/morph/morph.component";


@Component({
  selector: 'app-dashboard',
  imports: [FormsModule, MatCheckboxModule, MatRadioModule, MatExpansionModule, MatListModule, MatCardModule, MatGridListModule, MatButtonModule, MatDividerModule, MatIconModule, FilterComponent, BorderComponent, ThreshComponent, MorphComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent implements AfterViewInit, OnDestroy {


  @ViewChild('videoElement') videoElement!: ElementRef<HTMLVideoElement>;
  @ViewChild('canvasElement') canvasElement!: ElementRef<HTMLCanvasElement>;

  public readonly operationLabels: { [key: string]: string } = {
    gaussian_blur: 'Gaussian Blur',
    median_blur: 'Median Blur',
    grayscale: 'Tons de Cinza',
    hsv: 'HSV',
    threshold: 'Threshold',
    threshold_inv: 'Threshold Inv',
    threshold_trunc: 'Threshold Trunc',
    threshold_tozero: 'Threshold To Zero',
    threshold_tozero_inv: 'Threshold To Zero Inv',
    canny: 'Canny',
    find_contours: 'Encontrar borda',
    sobel: 'Sobel',
    dilate: 'Dilatação',
    erode: 'Erosão',
    open: 'Abertura',
    close: 'Fechamento',
    grad: 'Gradiente',
    tophat: 'Top Hat',
    blackhat: 'Black Hat'
  };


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

  public smoothingParams = {
    gaussian_blur: { ksize: 15 },
    median_blur: { ksize: 5 }
  };

  public edgeParams = {
    canny: { threshold1: 100, threshold2: 200 },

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

  public operationOrder: (keyof typeof this.activeOperations)[] = [];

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

  public handleOperationToggle(opName: string): void {
    // Aqui nós dizemos ao TypeScript: "Confie em mim, esta string é um nome de operação válido"
    this.onOperationToggle(opName as keyof typeof this.activeOperations);
  }

  public onOperationToggle(opName: keyof typeof this.activeOperations): void {
    const isChecked = this.activeOperations[opName];

    // Primeiro, remove a operação do array para evitar duplicatas.
    this.operationOrder = this.operationOrder.filter(op => op !== opName);

    // Se o checkbox foi MARCADO, adiciona a operação no FIM da fila.
    if (isChecked) {
      this.operationOrder.push(opName);
    }

    // Agora que a ordem está atualizada, reconstrua o pipeline.
    this.applyOperations();
  }

  private getParamsForOperation(opName: string): any {
    switch (opName) {
      // FILTROS BLUR
      case 'gaussian_blur': return { ksize: this.smoothingParams.gaussian_blur.ksize };
      case 'median_blur': return { ksize: this.smoothingParams.median_blur.ksize };

      // COR
      case 'grayscale': return {};
      case 'hsv': return {};

      // BINARIZAÇÃO
      case 'threshold':
      case 'threshold_inv':
      case 'threshold_trunc':
      case 'threshold_tozero':
      case 'threshold_tozero_inv':
        return {
          thresh_val: this.binarizationParams.threshold.thresh_val,
          max_val: this.binarizationParams.threshold.max_val
        };

      // BORDA
      case 'canny':
        return {
          threshold1: this.edgeParams.canny.threshold1,
          threshold2: this.edgeParams.canny.threshold2
        };

      // MORFOLOGIA
      case 'dilate':
        return {
          kernel_size: this.morphParams.dilate.kernelSize,
          iterations: this.morphParams.dilate.iterations
        };
      case 'erode':
        return {
          kernel_size: this.morphParams.erode.kernelSize,
          iterations: this.morphParams.erode.iterations
        };
      case 'open': return { kernel_size: this.morphParams.open.kernelSize };
      case 'close': return { kernel_size: this.morphParams.close.kernelSize };
      case 'grad': return { kernel_size: this.morphParams.grad.kernelSize };
      case 'tophat': return { kernel_size: this.morphParams.tophat.kernelSize };
      case 'blackhat': return { kernel_size: this.morphParams.blackhat.kernelSize };

      default: return {};
    }
  }


  public applyOperations(): void {
    const pipeline: any[] = [];

    // ETAPA 1: Adicionar a conversão de cor como a PRIMEIRA operação, se houver.
    if (this.activeOperations.grayscale) {
      pipeline.push({
        operation: 'grayscale',
        params: this.getParamsForOperation('grayscale')
      });
    } else if (this.activeOperations.hsv) {
      // Usamos 'else if' para garantir que apenas uma seja adicionada.
      pipeline.push({
        operation: 'hsv',
        params: this.getParamsForOperation('hsv')
      });
    }

    // ETAPA 2: Iterar sobre o `operationOrder` para adicionar o resto das operações.
    // O operationOrder agora só contém filtros que NÃO são de conversão de cor.
    this.operationOrder.forEach(opName => {
      // Verificação para garantir que a operação ainda está ativa
      if (this.activeOperations[opName]) {
        pipeline.push({
          operation: opName,
          params: this.getParamsForOperation(opName)
        });
      }
    });

    // Envia o pipeline final para o backend.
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
    // ATENÇÃO: Esta função NÃO mexe mais no array `operationOrder`.
    // Ela apenas define os flags de estado.

    this.activeOperations.grayscale = false;
    this.activeOperations.hsv = false;

    if (this.selectedColorConversion === 'grayscale') {
      this.activeOperations.grayscale = true;
    } else if (this.selectedColorConversion === 'hsv') {
      this.activeOperations.hsv = true;
    }

    // Apenas chama applyOperations, que agora saberá a ordem correta.
    this.applyOperations();
  }


}
