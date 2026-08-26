export function getFcmConfig() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  const enabled = Boolean(projectId && clientEmail && privateKey);

  return {
    enabled,
    projectId,
    clientEmail,
    privateKey,
  };
}
