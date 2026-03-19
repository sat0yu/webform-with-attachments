import { Storage } from "@google-cloud/storage";

const projectId = process.env.GCP_PROJECT_ID;
const clientEmail = process.env.GCP_CLIENT_EMAIL;
const privateKey = process.env.GCP_PRIVATE_KEY?.replace(/\\n/g, "\n");
const bucketName = process.env.GCS_BUCKET_NAME;

if (!projectId || !clientEmail || !privateKey || !bucketName) {
  throw new Error(
    "Missing required GCP environment variables: GCP_PROJECT_ID, GCP_CLIENT_EMAIL, GCP_PRIVATE_KEY, GCS_BUCKET_NAME"
  );
}

const storage = new Storage({
  projectId,
  credentials: {
    client_email: clientEmail,
    private_key: privateKey,
  },
});

const bucket = storage.bucket(bucketName);

export { storage, bucket, bucketName };
