/// <reference types="node" />
import { UpdatePlanUseCase } from '../core/application/plan/UpdatePlan.usecase';
import { SaveDraftUseCase } from '../core/application/plan/SaveDraft.usecase';
import { PlanDetailsSchema } from '../core/domain/plan.schemas';
import type { RouteModel } from '../core/domain/types';
import assert from 'node:assert/strict';
import { InitializePlanUseCase } from '../core/application/plan/InitializePlan.usecase';
import { GetDraftUseCase } from '../core/application/plan/GetDraft.usecase';
import type { RoutePlan } from '../core/domain/plan';

async function main() {
  const plan: RoutePlan = {
    id: 'draft-1', creatorId: 'owner', creatorName: 'Hiker', title: 'Trail',
    status: 'ready_for_gps', startPoint: { lat: 0, lng: 0 }, endPoint: { lat: 1, lng: 1 },
    waypoints: [], difficulty: 'moderado', startPointConfirmed: true, createdAt: 1, updatedAt: 2,
  };
  assert.deepEqual(await InitializePlanUseCase({ uid: 'owner', creatorName: 'Hiker' }, {
    loadLocalPlan: async () => plan,
  }), plan, 'Ready plans must survive restart');
  assert.deepEqual(await GetDraftUseCase({ uid: 'owner', id: plan.id }, {
    loadLocalPlan: async () => plan,
    getDraft: async () => { throw new Error('Offline'); },
  }), plan, 'The owned local draft must open without network');
  await assert.rejects(GetDraftUseCase({ uid: 'other', id: plan.id }, {
    loadLocalPlan: async () => plan, getDraft: async () => null,
  }));
  let cloud: RouteModel;
  const edited = { ...plan, terrainType: 'sendero', weather: 'viento', description: 'Paso de montaña' } as const;
  await SaveDraftUseCase({ plan: edited }, {
    saveDraft: async route => { cloud = route; },
    saveLocalPlan: async () => {},
  });
  const restore = () => GetDraftUseCase({ uid: 'owner', id: plan.id }, {
    getDraft: async () => cloud, loadLocalPlan: async () => null,
  });
  const reopened = await restore();
  assert.deepEqual(PlanDetailsSchema.parse(reopened), PlanDetailsSchema.parse(edited));
  await UpdatePlanUseCase({ ...reopened, weather: null, description: '' }, {
    updateDraft: async (_, patch) => { cloud = { ...cloud, ...patch }; },
    saveLocalPlan: async () => {},
  });
  assert.deepEqual(PlanDetailsSchema.parse(await restore()), { terrainType: 'sendero', weather: null, description: '' });
  assert.equal(PlanDetailsSchema.safeParse({ weather: 'inventado' }).success, false);
  assert.equal(PlanDetailsSchema.safeParse({ description: 'x'.repeat(5001) }).success, false);
  console.log('Plan recovery: ready state, offline open and ownership passed');
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
