import {
  collection,
  doc,
  getDocsFromServer,
  query,
  where,
  limit,
  serverTimestamp,
  runTransaction,
} from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { reportSchema, type RouteReport, type OpenReport } from "../../core/domain/routeReport";

export async function submitReport(input: RouteReport) {
  const report = reportSchema.parse(input);
  const reporterId = auth.currentUser?.uid;
  if (!reporterId) throw new Error("Inicia sesión para reportar.");
  const ref = doc(collection(db, "routeReports"));
  await runTransaction(
    db,
    async (tx) => {
      const route = await tx.get(doc(db, "routes", report.routeId));
      if (route.data()?.status !== "published") throw new Error("Ruta no disponible");
      tx.set(ref, {
        ...report,
        reporterId,
        title: route.data()?.title,
        status: "open",
        createdAt: serverTimestamp(),
      });
    },
    { maxAttempts: 2 },
  );
}
export async function listOpenReports(): Promise<OpenReport[]> {
  const page = await getDocsFromServer(
    query(collection(db, "routeReports"), where("status", "==", "open"), limit(25)),
  );
  return page.docs.map((row) => ({
    id: row.id,
    title: String(row.data().title),
    ...reportSchema.parse(row.data()),
  }));
}
export async function closeReport(id: string) {
  const ref = doc(db, "routeReports", id);
  await runTransaction(
    db,
    async (tx) => {
      const data = (await tx.get(ref)).data();
      if (data?.status === "open")
        tx.update(ref, {
          status: "closed",
          closedBy: auth.currentUser?.uid,
          closedAt: serverTimestamp(),
        });
    },
    { maxAttempts: 2 },
  );
}
