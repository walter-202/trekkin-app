import React from 'react';
import { PlanForm } from './PlanForm';

export const CreateRouteView = ({ onSaved }: { onSaved: () => void }) => (
  <PlanForm mode="create" onNext={onSaved} />
);
