import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-border',
  imports: [
    MatExpansionModule,
    MatIconModule,
    MatCheckboxModule,
    FormsModule
  ],
  templateUrl: './border.component.html',
  styleUrl: './border.component.scss'
})
export class BorderComponent {
  @Input() activeOperations: any;
  @Input() edgeParams: any;

  @Output() operationToggle = new EventEmitter<string>();

  // Função local para atualizar os parâmetros do Canny
  onEdgeSliderChange(param: 'threshold1' | 'threshold2', event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    const value = Number(inputElement.value);

    if (param === 'threshold1') {
      this.edgeParams.canny.threshold1 = value;
    } else if (param === 'threshold2') {
      this.edgeParams.canny.threshold2 = value;
    }
  }

  // Avisa o pai que a ordem das operações precisa ser atualizada
  requestOperationToggle(opName: string): void {
    this.operationToggle.emit(opName);
  }
}