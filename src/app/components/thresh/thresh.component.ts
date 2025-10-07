import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-thresh',
  imports: [
    MatExpansionModule,
    MatIconModule,
    MatCheckboxModule,
    FormsModule
  ],
  templateUrl: './thresh.component.html',
  styleUrl: './thresh.component.scss'
})
export class ThreshComponent {
  @Input() activeOperations: any;
  @Input() binarizationParams: any;

  @Output() operationToggle = new EventEmitter<string>();

  // Função local para atualizar os parâmetros
  onBinarizationSliderChange(param: 'thresh_val' | 'max_val', event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    const value = Number(inputElement.value);

    if (param === 'thresh_val') {
      this.binarizationParams.threshold.thresh_val = value;
    } else if (param === 'max_val') {
      this.binarizationParams.threshold.max_val = value;
    }
  }

  // Avisa o pai sobre a mudança
  requestOperationToggle(opName: string): void {
    this.operationToggle.emit(opName);
  }

}