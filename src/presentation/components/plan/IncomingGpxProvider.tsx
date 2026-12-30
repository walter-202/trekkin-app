import React, { createContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';
import { useAuth } from '../../../infrastructure/auth/AuthContext';
import { watchIncomingGpx, type IncomingGpx } from '../../../infrastructure/share/incomingGpx';
import { ConfirmActionModal } from '../../views/profile/ConfirmActionModal';

export const IncomingGpxContext = createContext<IncomingGpx | null>(null);

export function IncomingGpxProvider({
  children,
  onPlan,
}: {
  children: ReactNode;
  onPlan?: () => void;
}) {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid;
  const [request, setRequest] = useState<IncomingGpx | null>(null);
  const [accepted, setAccepted] = useState(false);
  useLayoutEffect(() => {
    setRequest(null);
    return watchIncomingGpx(uid, (next) => {
      setAccepted(false);
      setRequest(next);
    }, () => {
      Alert.alert('Archivo GPX sin leer', 'Inicia sesión y vuelve a abrir el archivo con Trekkin.');
    });
  }, [uid]);
  const pending = request?.ownerId === uid ? request : null;
  return (
    <IncomingGpxContext.Provider value={accepted ? pending : null}>
      {children}
      {pending && !accepted && (
        <ConfirmActionModal
          visible
          title="Archivo GPX recibido"
          message="En Planificar, elige «Crear nueva ruta». Trekkin solo leerá el archivo cuando pulses «Leer e importar GPX» en un borrador sin trazado."
          tone="primary"
          confirmLabel={onPlan ? 'Ir a Planificar' : 'Entendido'}
          onCancel={pending.discard}
          onConfirm={() => {
            setAccepted(true);
            onPlan?.();
          }}
        />
      )}
    </IncomingGpxContext.Provider>
  );
}
