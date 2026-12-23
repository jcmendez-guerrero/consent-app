import { useEffect, useRef } from "react";

// `.current` es false cuando el usuario ya ha salido de la página. Tras un guardado lento hay que
// mirarlo antes de navegar o de desmarcar cambios: ya serían los de otra pantalla.
export function usePaginaAbierta() {
  const abierta = useRef(false);
  useEffect(() => {
    abierta.current = true;
    return () => {
      abierta.current = false;
    };
  }, []);
  return abierta;
}
