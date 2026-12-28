import React from 'react';
import { PlanForm } from './PlanForm';

export const PlanEditorView = ({ onContinue }: { onContinue: () => void }) => (
  <PlanForm mode="edit" onNext={onContinue} />
);
