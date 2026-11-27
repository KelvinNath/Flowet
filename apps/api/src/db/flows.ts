import {
  MongoClient,
  ObjectId,
  type Collection,
  type Filter,
  type WithId,
} from "mongodb";
import {
  flowDescriptionSchema,
  flowEnabledSchema,
  flowNameSchema,
  flowStepsSchema,
  storedFlowSchema,
  type StoredFlow,
} from "@flowlet/shared";

const flowCollectionName = "flows";

type FlowDocument = StoredFlow & {
  createdAt: Date;
};

export type FlowRecord = StoredFlow & {
  id: string;
  createdAt: Date;
};

export type FlowListRecord = {
  id: string;
  name: string;
  description: string | null;
  enabled: boolean;
  createdAt: Date;
};

/** Serves find + sort({ createdAt: -1 }) + limit. Omits steps and webhookSecret. */
export const flowListProjection = {
  name: 1,
  description: 1,
  enabled: 1,
  createdAt: 1,
} as const;

export type FlowPatch = Partial<
  Pick<StoredFlow, "name" | "description" | "enabled" | "steps">
>;

export function createFlowRepository(collection: Collection<FlowDocument>) {
  return {
    async ensureIndexes(): Promise<void> {
      await collection.createIndex(
        { createdAt: -1 },
        { name: "flows_createdAt_desc" },
      );
    },

    async insert(input: StoredFlow): Promise<FlowRecord> {
      const flow = storedFlowSchema.parse(input);
      const createdAt = new Date();
      const _id = new ObjectId();
      await collection.insertOne({ _id, ...flow, createdAt });
      return { id: _id.toHexString(), ...flow, createdAt };
    },

    async findById(id: string): Promise<FlowRecord | null> {
      const filter = idFilter(id);
      if (!filter) {
        return null;
      }
      const document = await collection.findOne(filter);
      return document ? toRecord(document) : null;
    },

    async list(limit: number): Promise<FlowListRecord[]> {
      assertLimit(limit);
      const documents = await collection
        .find({}, { projection: flowListProjection })
        .sort({ createdAt: -1 })
        .limit(limit)
        .toArray();

      return documents.map((document) => toListRecord(document));
    },

    async update(id: string, patch: FlowPatch): Promise<boolean> {
      const set: Partial<StoredFlow> = {};
      if (patch.name !== undefined) {
        set.name = flowNameSchema.parse(patch.name);
      }
      if (patch.description !== undefined) {
        set.description = flowDescriptionSchema.parse(patch.description);
      }
      if (patch.enabled !== undefined) {
        set.enabled = flowEnabledSchema.parse(patch.enabled);
      }
      if (patch.steps !== undefined) {
        set.steps = flowStepsSchema.parse(patch.steps);
      }
      if (Object.keys(set).length === 0) {
        return false;
      }

      const filter = idFilter(id);
      if (!filter) {
        return false;
      }
      const result = await collection.updateOne(filter, { $set: set });
      return result.matchedCount === 1;
    },

    async delete(id: string): Promise<boolean> {
      const filter = idFilter(id);
      if (!filter) {
        return false;
      }
      const result = await collection.deleteOne(filter);
      return result.deletedCount === 1;
    },

    async listIndexes(): Promise<string[]> {
      const indexes = await collection.indexes();
      return indexes.flatMap((index) => (index.name ? [index.name] : []));
    },
  };
}

export type FlowRepository = ReturnType<typeof createFlowRepository>;

export async function ensureFlows(mongoUrl: string): Promise<{
  client: MongoClient;
  flows: ReturnType<typeof createFlowRepository>;
}> {
  const client = new MongoClient(mongoUrl);
  await client.connect();
  const database = client.db();
  const existing = await database
    .listCollections({ name: flowCollectionName }, { nameOnly: true })
    .toArray();
  if (existing.length === 0) {
    await database.createCollection(flowCollectionName);
  }

  const collection = database.collection<FlowDocument>(flowCollectionName);
  const flows = createFlowRepository(collection);
  await flows.ensureIndexes();
  return { client, flows };
}

function idFilter(id: string): Filter<FlowDocument> | null {
  if (!ObjectId.isValid(id)) {
    return null;
  }
  return { _id: new ObjectId(id) };
}

function toListRecord(document: WithId<FlowDocument>): FlowListRecord {
  return {
    id: document._id.toHexString(),
    name: document.name,
    description: document.description,
    enabled: document.enabled,
    createdAt: document.createdAt,
  };
}

function toRecord(document: WithId<FlowDocument>): FlowRecord {
  return {
    id: document._id.toHexString(),
    name: document.name,
    description: document.description,
    enabled: document.enabled,
    steps: document.steps,
    webhookSecret: document.webhookSecret,
    createdAt: document.createdAt,
  };
}

function assertLimit(limit: number): void {
  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error("Flow list limit must be a positive integer");
  }
}
