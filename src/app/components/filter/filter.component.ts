import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { FormsModule } from '@angular/forms';


@Component({
  selector: 'app-filter',
  imports: [MatExpansionModule,
    MatIconModule,
    MatCheckboxModule,
    FormsModule],
  templateUrl: './filter.component.html',
  styleUrl: './filter.component.scss'
})
export class FilterComponent {
  // Recebe os dados do componente pai
  @Input() activeOperations: any;
  @Input() smoothingParams: any;

  // Emite um evento para o pai quando uma operação precisa ser aplicada
  @Output() operationsChange = new EventEmitter<void>();


  @Output() operationToggle = new EventEmitter<string>();

  // Função local para lidar com a mudança do slider
  onFilterSliderChange(filterType: 'gaussian_blur' | 'median_blur', event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    let value = Number(inputElement.value);

    // Garante que o ksize seja sempre um número ímpar
    if (value % 2 === 0) {
      value = value + 1;
    }

    if (filterType === 'gaussian_blur') {
      this.smoothingParams.gaussian_blur.ksize = value;
    } else if (filterType === 'median_blur') {
      this.smoothingParams.median_blur.ksize = value;
    }
  }

  // Função local que simplesmente avisa o pai para aplicar as operações
  requestOperationsUpdate(): void {
    this.operationsChange.emit();
  }

   requestOperationToggle(opName: string): void {
    // Emite o nome do filtro (ex: 'gaussian_blur') para o componente pai
    this.operationToggle.emit(opName);
  }
}
