/**
 * Automated Acceptance Test Suite: HU-01 & HU-02
 * Clean Architecture - Pure Domain & Application Use Cases + Persistence Verification
 *
 * Scope:
 * - HU-01: Registrar Cuenta (C1 to C6)
 * - HU-02: Iniciar y Cerrar Sesión (C1 to C10)
 */

import { RegisterSchema, LoginSchema, normalizeUsername, UpdateProfileSchema, ChangePasswordSchema } from '../core/domain/auth.schemas';
import { RegisterUserUseCase, RegisterPorts, RegisterArgs } from '../core/application/auth/RegisterUser.usecase';
import { LoginUserUseCase, LoginPorts } from '../core/application/auth/LoginUser.usecase';
import { LogoutUserUseCase, LogoutPorts } from '../core/application/auth/LogoutUser.usecase';
import { UpdateUserProfileUseCase } from '../core/application/auth/UpdateUserProfile.usecase';
import { ChangePasswordUseCase } from '../core/application/auth/ChangePassword.usecase';
import { UserProfile } from '../core/domain/types';
import { isNetworkError, AUTH_STORAGE_KEY } from '../infrastructure/auth/AuthContext';
import { testFirestoreConnection } from '../infrastructure/firebase/config';

interface TestResult {
  id: string;
  hu: 'HU-01' | 'HU-02' | 'INFRA';
  criterion: string;
  passed: boolean;
  detail: string;
}

const results: TestResult[] = [];

function recordTest(hu: 'HU-01' | 'HU-02' | 'INFRA', criterion: string, passed: boolean, detail: string) {
  results.push({
    id: `${hu}-${results.length + 1}`,
    hu,
    criterion,
    passed,
    detail,
  });
}

export async function runAuthAcceptanceTests(): Promise<TestResult[]> {
  // =========================================================================
  // HU-01: REGISTRAR CUENTA
  // =========================================================================

  // HU-01 C2 & C3: RegisterSchema accepts valid 6-field inputs
  const validRegistration: RegisterArgs = {
    displayName: 'Mateo Condori',
    email: 'mateo.condori@trekkinapp.bo',
    username: 'mateo_andes',
    password: 'Password123!',
    confirmPassword: 'Password123!',
    acceptTerms: true,
  };

  const parsedValid = RegisterSchema.safeParse(validRegistration);
  recordTest(
    'HU-01',
    'C2/C3: Validación de campos obligatorios con Zod (Nombre, Email, Usuario, Password, Confirmación, Términos)',
    parsedValid.success,
    parsedValid.success ? 'Schema validó exitosamente todos los campos requeridos' : JSON.stringify(parsedValid)
  );

  // HU-01 C3: Rejects passwords shorter than 8 characters
  const shortPass = RegisterSchema.safeParse({ ...validRegistration, password: '123', confirmPassword: '123' });
  recordTest(
    'HU-01',
    'C3: Rechazo de contraseñas menores a 8 caracteres',
    !shortPass.success && shortPass.error.issues[0]?.message.includes('8 caracteres'),
    !shortPass.success ? shortPass.error.issues[0]?.message : 'Falló: se aceptó contraseña corta'
  );

  // HU-01 C3: Rejects mismatched passwords with explicit confirmPassword path
  const mismatched = RegisterSchema.safeParse({ ...validRegistration, confirmPassword: 'DifferentPassword123!' });
  const mismatchIssue = !mismatched.success
    ? mismatched.error.issues.find((i) => i.path[0] === 'confirmPassword' && i.message.includes('no coinciden'))
    : undefined;
  recordTest(
    'HU-01',
    'C3: Rechazo de confirmación de contraseña dispar (path confirmPassword)',
    Boolean(mismatchIssue),
    mismatchIssue ? mismatchIssue.message : 'Falló: no se reportó mismatch en confirmPassword'
  );

  // HU-01 C3: Mismatched password surfaces even when other fields are invalid
  const multiInvalid = RegisterSchema.safeParse({
    displayName: 'Ab',
    email: 'not-an-email',
    username: 'a',
    password: '123',
    confirmPassword: '456',
    acceptTerms: false,
  });
  const multiMismatchIssue = !multiInvalid.success
    ? multiInvalid.error.issues.find((i) => i.path[0] === 'confirmPassword' && i.message.includes('no coinciden'))
    : undefined;
  recordTest(
    'HU-01',
    'C3: Error de contraseñas distintas aparece junto a otros errores de validación',
    Boolean(multiMismatchIssue) && !multiInvalid.success && multiInvalid.error.issues.length >= 5,
    multiMismatchIssue && !multiInvalid.success
      ? `issues=${multiInvalid.error.issues.length}, confirmPassword="${multiMismatchIssue.message}"`
      : 'Falló: el mismatch se ocultó cuando otros campos eran inválidos'
  );

  // HU-01 C3: Rejects invalid email
  const badEmail = RegisterSchema.safeParse({ ...validRegistration, email: 'not-an-email' });
  recordTest(
    'HU-01',
    'C3: Rechazo de correo con formato inválido',
    !badEmail.success && badEmail.error.issues[0]?.message.includes('válido'),
    !badEmail.success ? badEmail.error.issues[0]?.message : 'Falló: se aceptó correo inválido'
  );

  // HU-01 C3: Rejects terms not accepted
  const unacceptedTerms = RegisterSchema.safeParse({ ...validRegistration, acceptTerms: false });
  recordTest(
    'HU-01',
    'C3: Exigencia de aceptación de normas de seguridad en montaña',
    !unacceptedTerms.success && unacceptedTerms.error.issues[0]?.message.includes('seguridad'),
    !unacceptedTerms.success ? unacceptedTerms.error.issues[0]?.message : 'Falló: se permitió registrar sin aceptar términos'
  );

  // HU-01: Username normalization helper
  const normalized = normalizeUsername('@mi_usuario', 'correo@test.bo');
  recordTest(
    'HU-01',
    'C2: Normalización de nombre de usuario (remueve @ inicial)',
    normalized === 'mi_usuario',
    `Normalizado: ${normalized}`
  );

  // HU-01 C4 & C6: RegisterUserUseCase assigns 'user' role automatically and does not auto-login
  let createdProfileInDB: UserProfile | null = null;
  const mockRegisterPorts: RegisterPorts = {
    createAuthAccount: async (email) => ({ uid: `mock-uid-${Date.now()}` }),
    createProfile: async (profile) => {
      createdProfileInDB = profile;
    },
  };

  const createdUser = await RegisterUserUseCase(validRegistration, mockRegisterPorts);
  recordTest(
    'HU-01',
    'C4: Asignación automática de rol básico "user"',
    createdUser.role === 'user' && (createdProfileInDB as UserProfile | null)?.role === 'user',
    `Rol asignado en dominio y persistencia: ${createdUser.role}`
  );

  recordTest(
    'HU-01',
    'C4: Inicialización de métricas y estado no bloqueado (summitsCount: 0, isBlocked: false)',
    createdUser.summitsCount === 0 && createdUser.isBlocked === false,
    `summits: ${createdUser.summitsCount}, isBlocked: ${createdUser.isBlocked}`
  );

  // HU-01: Rejection on duplicate email
  const duplicatePorts: RegisterPorts = {
    createAuthAccount: async () => {
      const err: any = new Error('The email address is already in use by another account.');
      err.code = 'auth/email-already-in-use';
      throw err;
    },
    createProfile: async () => {},
  };

  let duplicateCaught = false;
  try {
    await RegisterUserUseCase(validRegistration, duplicatePorts);
  } catch (err: any) {
    duplicateCaught = err?.code === 'auth/email-already-in-use';
  }
  recordTest(
    'HU-01',
    'C3: Detección y bloqueo de registro duplicado (email-already-in-use)',
    duplicateCaught,
    duplicateCaught ? 'Error auth/email-already-in-use propagado fielmente' : 'No se bloqueó duplicado'
  );

  // =========================================================================
  // HU-02: INICIAR Y CERRAR SESIÓN
  // =========================================================================

  // HU-02 C4: LoginSchema validation
  const validLogin = { email: 'mateo.condori@trekkinapp.bo', password: 'Password123!' };
  const loginValidation = LoginSchema.safeParse(validLogin);
  recordTest(
    'HU-02',
    'C4: Validación Zod de credenciales de acceso',
    loginValidation.success,
    loginValidation.success ? 'LoginSchema validó correo y contraseña' : 'Error en schema'
  );

  // HU-02 C5 & C7: LoginUserUseCase logs in, synchronizes role, and saves session
  let savedSession: UserProfile | null = null;
  const mockLoginPorts: LoginPorts = {
    signIn: async (email) => ({ uid: 'user-123', email }),
    getProfile: async (uid) => ({
      uid,
      email: 'mateo.condori@trekkinapp.bo',
      displayName: 'Mateo Condori',
      username: 'mateo_andes',
      summitsCount: 5,
      gpsAccuracy: '±2.4m',
      role: 'user',
      isBlocked: false,
      createdAt: 1717000000000,
    }),
    createProfile: async () => {},
    saveSession: async (p) => {
      savedSession = p;
    },
  };

  const loggedUser = await LoginUserUseCase(validLogin, mockLoginPorts);
  recordTest(
    'HU-02',
    'C5/C7: Inicio de sesión válido y guardado de sesión persistente',
    loggedUser.uid === 'user-123' && (savedSession as UserProfile | null)?.uid === 'user-123',
    `Sesión persistida para UID: ${(savedSession as UserProfile | null)?.uid}`
  );

  // HU-02 C6: Account blocked rejection
  const blockedLoginPorts: LoginPorts = {
    signIn: async (email) => ({ uid: 'blocked-uid', email }),
    getProfile: async (uid) => ({
      uid,
      email: 'blocked@trekkinapp.bo',
      displayName: 'Usuario Bloqueado',
      role: 'user',
      isBlocked: true,
      createdAt: 1717000000000,
    }),
    createProfile: async () => {},
    saveSession: async () => {},
  };

  let blockedCaught = false;
  try {
    await LoginUserUseCase(validLogin, blockedLoginPorts);
  } catch (err: any) {
    blockedCaught = err.message.includes('bloqueada');
  }
  recordTest(
    'HU-02',
    'C6: Rechazo y bloqueo inmediato de inicio de sesión para cuentas suspendidas (isBlocked)',
    blockedCaught,
    blockedCaught ? 'Excepción de cuenta bloqueada lanzada correctamente' : 'Falló: cuenta bloqueada pudo acceder'
  );

  // HU-02 C10: LogoutUserUseCase clears Firebase and session
  let signOutCalled = false;
  let sessionCleared = false;
  const mockLogoutPorts: LogoutPorts = {
    signOut: async () => {
      signOutCalled = true;
    },
    clearSession: async () => {
      sessionCleared = true;
    },
  };

  await LogoutUserUseCase(mockLogoutPorts);
  recordTest(
    'HU-02',
    'C10: Cierre seguro de sesión (signOut + eliminación de sesión local)',
    signOutCalled && sessionCleared,
    `signOut: ${signOutCalled}, clearSession: ${sessionCleared}`
  );

  // HU-02 C7: Storage key verification
  recordTest(
    'HU-02',
    'C7: Clave canónica de almacenamiento sin referencia al proyecto anterior',
    AUTH_STORAGE_KEY === 'trekkin_auth_user',
    `Clave activa: ${AUTH_STORAGE_KEY}`
  );

  // Error classifier test (Network vs Bad Credentials)
  const isNetwork = isNetworkError({ code: 'auth/network-request-failed' });
  const isCredential = isNetworkError({ code: 'auth/invalid-credential' });
  recordTest(
    'HU-02',
    'C6: Clasificador de errores (diferencia sin red vs credenciales incorrectas)',
    isNetwork === true && isCredential === false,
    `network-request-failed -> ${isNetwork}, invalid-credential -> ${isCredential}`
  );

  // =========================================================================
  // HU-02: MODIFICAR DATOS DE USUARIO (C11)
  // =========================================================================

  // HU-02 C11: Validación sintáctica con UpdateProfileSchema (solo displayName + username)
  const validProfileUpdate = {
    displayName: 'Alejandro Condori Murillo',
    username: '@caminante_andino',
  };
  const parsedUpdate = UpdateProfileSchema.safeParse(validProfileUpdate);
  recordTest(
    'HU-02',
    'C11: UpdateProfileSchema valida displayName y username y normaliza alias',
    parsedUpdate.success &&
      parsedUpdate.data.username === 'caminante_andino' &&
      Object.keys(parsedUpdate.data).sort().join(',') === 'displayName,username',
    parsedUpdate.success ? `keys=${Object.keys(parsedUpdate.data).join(',')}, username=${parsedUpdate.data.username}` : JSON.stringify(parsedUpdate)
  );

  // HU-02 C11: Rechazo de nombre demasiado corto (< 3 caracteres)
  const shortNameUpdate = UpdateProfileSchema.safeParse({
    displayName: 'Al',
    username: 'caminante',
  });
  recordTest(
    'HU-02',
    'C11: Rechazo de nombre completo menor a 3 caracteres',
    shortNameUpdate.success === false,
    shortNameUpdate.success ? 'Falló validación' : 'Nombre corto rechazado correctamente'
  );

  // HU-02 C11: Rechazo de caracteres no permitidos en username (espacios, signos)
  const invalidUserUpdate = UpdateProfileSchema.safeParse({
    displayName: 'Alejandro Condori',
    username: 'caminante andino!',
  });
  recordTest(
    'HU-02',
    'C11: Rechazo de caracteres especiales y espacios en el alias',
    invalidUserUpdate.success === false,
    invalidUserUpdate.success ? 'Falló validación' : 'Alias inválido rechazado correctamente'
  );

  // HU-02 C11: Caso de uso UpdateUserProfileUseCase actualiza datos y persiste solo displayName + username
  let dbUpdatesReceived: Record<string, unknown> | null = null;
  let sessionSaved: UserProfile | null = null;
  const mockCurrentProfile: UserProfile = {
    uid: 'user-caminante-123',
    email: 'a.condori@trekbolivia.bo',
    displayName: 'Alejandro Antiguo',
    username: 'antiguo_alias',
    bio: 'Perfil legado en lectura',
    role: 'user',
    isBlocked: false,
    createdAt: 1710000000000,
  };

  const updatedProfileResult = await UpdateUserProfileUseCase(
    'user-caminante-123',
    {
      displayName: 'Alejandro Condori Murillo',
      username: 'caminante_andino',
      bio: 'Campo extra ignorado',
    },
    mockCurrentProfile,
    {
      updateProfileInDb: async (_uid, updates) => {
        dbUpdatesReceived = updates as Record<string, unknown>;
      },
      saveSession: async (synced) => {
        sessionSaved = synced;
      },
    }
  );

  const dbUpdateKeys = dbUpdatesReceived ? Object.keys(dbUpdatesReceived).sort().join(',') : '';
  recordTest(
    'HU-02',
    'C11: UpdateUserProfileUseCase envía solo displayName/username y preserva campos legados en lectura',
    updatedProfileResult.displayName === 'Alejandro Condori Murillo' &&
      updatedProfileResult.username === 'caminante_andino' &&
      updatedProfileResult.bio === 'Perfil legado en lectura' &&
      dbUpdateKeys === 'displayName,username' &&
      sessionSaved !== null,
    `dbKeys=${dbUpdateKeys}, displayName=${updatedProfileResult.displayName}, username=${updatedProfileResult.username}, legacyBio=${updatedProfileResult.bio}`
  );

  // HU-02 C11: Invariante estricto: el email y rol permanecen inmutables
  recordTest(
    'HU-02',
    'C11: Invariante de seguridad: email y rol permanecen inmutables en la actualización',
    updatedProfileResult.email === mockCurrentProfile.email &&
      updatedProfileResult.role === mockCurrentProfile.role &&
      updatedProfileResult.uid === mockCurrentProfile.uid,
    `email=${updatedProfileResult.email}, role=${updatedProfileResult.role}`
  );

  // HU-02 C11: Intento de actualizar perfil bloqueado es rechazado
  let blockedRejected = false;
  try {
    await UpdateUserProfileUseCase(
      'user-blocked-1',
      { displayName: 'Nuevo Nombre', username: 'nuevo_alias' },
      { ...mockCurrentProfile, uid: 'user-blocked-1', isBlocked: true },
      {
        updateProfileInDb: async () => {},
      }
    );
  } catch (err: any) {
    blockedRejected = err.message.includes('suspendida');
  }

  recordTest(
    'HU-02',
    'C11: Cuenta suspendida no puede modificar datos de perfil',
    blockedRejected,
    blockedRejected ? 'Rechazo controlado por cuenta suspendida' : 'No se rechazó la cuenta bloqueada'
  );

  // =========================================================================
  // HU-02 (BK-042): CAMBIAR CONTRASEÑA
  // =========================================================================

  // Validación válida
  const validPasswordChange = {
    currentPassword: 'OldPassword123!',
    newPassword: 'NewPassword456!',
    confirmPassword: 'NewPassword456!',
  };
  const parsedChangeValid = ChangePasswordSchema.safeParse(validPasswordChange);
  recordTest(
    'HU-02',
    'BK-042: ChangePasswordSchema acepta contraseñas válidas y distintas',
    parsedChangeValid.success,
    parsedChangeValid.success ? 'Schema validó correctamente el cambio' : JSON.stringify(parsedChangeValid)
  );

  // Mismatch alongside other invalid fields
  const changeMultiInvalid = ChangePasswordSchema.safeParse({
    currentPassword: '',
    newPassword: '123',
    confirmPassword: '456',
  });
  const changeMismatch = !changeMultiInvalid.success
    ? changeMultiInvalid.error.issues.find((i) => i.path[0] === 'confirmPassword' && i.message.includes('no coinciden'))
    : undefined;
  recordTest(
    'HU-02',
    'BK-042: Mismatch en confirmPassword se reporta junto a otros errores',
    Boolean(changeMismatch) && !changeMultiInvalid.success && changeMultiInvalid.error.issues.length >= 3,
    changeMismatch && !changeMultiInvalid.success
      ? `issues=${changeMultiInvalid.error.issues.length}, confirmPassword="${changeMismatch.message}"`
      : 'Falló: mismatch oculto con otros errores'
  );

  // Same password rejected
  const samePassword = ChangePasswordSchema.safeParse({
    currentPassword: 'SamePassword123!',
    newPassword: 'SamePassword123!',
    confirmPassword: 'SamePassword123!',
  });
  const sameIssue = !samePassword.success
    ? samePassword.error.issues.find((i) => i.path[0] === 'newPassword' && i.message.includes('diferente'))
    : undefined;
  recordTest(
    'HU-02',
    'BK-042: Rechaza nueva contraseña igual a la actual',
    Boolean(sameIssue),
    sameIssue ? sameIssue.message : 'Falló: se permitió reusar la misma contraseña'
  );

  // Use case success order: reauthenticate -> updatePassword
  const callOrder: string[] = [];
  await ChangePasswordUseCase(validPasswordChange, {
    reauthenticate: async (pwd) => {
      callOrder.push(`reauth:${pwd}`);
    },
    updatePassword: async (pwd) => {
      callOrder.push(`update:${pwd}`);
    },
  });
  recordTest(
    'HU-02',
    'BK-042: ChangePasswordUseCase reautentica antes de actualizar contraseña',
    callOrder.join('|') === 'reauth:OldPassword123!|update:NewPassword456!',
    `orden=${callOrder.join(' -> ')}`
  );

  // Wrong current password stops before updatePassword
  let updateCalledOnWrongPwd = false;
  let wrongPwdMsg = '';
  try {
    await ChangePasswordUseCase(validPasswordChange, {
      reauthenticate: async () => {
        const err: any = new Error('wrong password');
        err.code = 'auth/wrong-password';
        throw err;
      },
      updatePassword: async () => {
        updateCalledOnWrongPwd = true;
      },
    });
  } catch (err: any) {
    wrongPwdMsg = String(err?.message || '');
  }
  recordTest(
    'HU-02',
    'BK-042: Contraseña actual incorrecta bloquea actualización y muestra error en español',
    !updateCalledOnWrongPwd && wrongPwdMsg.includes('actual es incorrecta'),
    wrongPwdMsg || 'No lanzó error'
  );

  // Network error mapped cleanly
  let netErrMsg = '';
  try {
    await ChangePasswordUseCase(validPasswordChange, {
      reauthenticate: async () => {
        const err: any = new Error('network error');
        err.code = 'auth/network-request-failed';
        throw err;
      },
      updatePassword: async () => {},
      isNetworkError,
    });
  } catch (err: any) {
    netErrMsg = String(err?.message || '');
  }
  recordTest(
    'HU-02',
    'BK-042: Error de red en cambio de contraseña conserva mensaje de conectividad',
    netErrMsg.toLowerCase().includes('sin conexión'),
    netErrMsg || 'No lanzó error de red'
  );

  // requires-recent-login & weak-password mapped cleanly
  let recentLoginMsg = '';
  try {
    await ChangePasswordUseCase(validPasswordChange, {
      reauthenticate: async () => {},
      updatePassword: async () => {
        const err: any = new Error('recent login');
        err.code = 'auth/requires-recent-login';
        throw err;
      },
    });
  } catch (err: any) {
    recentLoginMsg = String(err?.message || '');
  }
  recordTest(
    'HU-02',
    'BK-042: Error requires-recent-login traducido al español',
    recentLoginMsg.toLowerCase().includes('vuelve a iniciar sesión'),
    recentLoginMsg || 'No lanzó error requires-recent-login'
  );

  // =========================================================================
  // INFRA: FIRESTORE CONNECTIVITY
  // =========================================================================
  const firestoreLive = await testFirestoreConnection();
  recordTest(
    'INFRA',
    'Conectividad con Google Cloud Firestore (ai-studio-trekkingbolivia database)',
    firestoreLive,
    firestoreLive ? 'Servidor Firestore accesible y evaluando reglas de seguridad' : 'No se pudo conectar a Firestore'
  );

  return results;
}

// If executed directly via `npx tsx src/tests/auth_hu1_hu2.test.ts`
if (typeof process !== 'undefined' && Array.isArray(process.argv) && process.argv.some((arg) => arg.includes('auth_hu1_hu2'))) {
  console.log('\n============================================================');
  console.log('       TREKKIN APP — SUITE DE ACEPTACIÓN HU-01 & HU-02      ');
  console.log('============================================================\n');

  runAuthAcceptanceTests().then((allResults) => {
    let failedCount = 0;
    allResults.forEach((r) => {
      const statusIcon = r.passed ? '✓ PASS' : '✗ FAIL';
      console.log(`[${statusIcon}] [${r.hu}] ${r.criterion}`);
      console.log(`        Detalle: ${r.detail}\n`);
      if (!r.passed) failedCount++;
    });

    console.log('------------------------------------------------------------');
    console.log(`Total Pruebas: ${allResults.length} | Aprobadas: ${allResults.length - failedCount} | Fallidas: ${failedCount}`);
    console.log('------------------------------------------------------------\n');

    if (failedCount > 0) {
      process.exit(1);
    } else {
      console.log('🎉 TODAS LAS PRUEBAS DE ACEPTACIÓN HU-01 Y HU-02 PASARON AL 100%.\n');
      process.exit(0);
    }
  }).catch((err) => {
    console.error('Error fatal al ejecutar pruebas:', err);
    process.exit(1);
  });
}
