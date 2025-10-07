import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-morph',
  imports: [MatExpansionModule,
    MatIconModule,
    MatCheckboxModule,
    FormsModule],
  templateUrl: './morph.component.html',
  styleUrl: './morph.component.scss'
})
export class MorphComponent {
  @Input() activeOperations: any;
  @Input() morphParams: any;

  @Output() operationToggle = new EventEmitter<string>();

  // Função local que atualiza os parâmetros de qualquer operação morfológica
  onSliderChange(operation: string, param: 'kernelSize' | 'iterations', event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    const value = Number(inputElement.value);

    // Garante que o kernel size seja sempre ímpar
    if (param === 'kernelSize' && value % 2 === 0) {
      // Esta verificação é opcional mas boa prática para morfologia
      return;
    }

    if (this.morphParams[operation] && (param in this.morphParams[operation])) {
      (this.morphParams[operation] as any)[param] = value;
    }
  }

  // Avisa o pai sobre a mudança para atualizar o pipeline
  requestOperationToggle(opName: string): void {
    this.operationToggle.emit(opName);
  }
}