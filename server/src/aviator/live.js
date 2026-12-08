let current = null;

export function getLive() {
  return current;
}

export function setLive(next) {
  current = next;
}
