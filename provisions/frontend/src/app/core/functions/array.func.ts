export function createArray(start: number, stop: number, step: number): any[] {
  let result = [];
  for (let i = start; i <= stop; i += step) {
    result.push(i);
  }
  return result;
}
