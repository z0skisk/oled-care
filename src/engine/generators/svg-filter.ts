import type {Theme} from '../definitions';
import {createFilterMatrix} from './utils/matrix';

function toSVGMatrix(matrix: number[][]): string {
  return matrix
    .slice(0, 4)
    .map((row) => row.map((v) => v.toFixed(3)).join(' '))
    .join(' ');
}

export function getSVGFilterMatrixValue(config: Theme): string {
  return toSVGMatrix(createFilterMatrix(config));
}
