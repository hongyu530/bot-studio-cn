import { readFile } from 'node:fs/promises';
import { MIN_METHOD_COUNT, MIN_TYPE_COUNT } from './lib/schema-constraints.mjs';

const schemaPath = new URL('../public/schema/bot-api.json', import.meta.url);
const docsSchemaPath = new URL('../docs/schema/bot-api.json', import.meta.url);
const checkDocsSchema = process.argv.includes('--docs');

const schemaJson = await readFile(schemaPath, 'utf8');
const schema = JSON.parse(schemaJson);

if (!Array.isArray(schema.methods) || schema.methods.length === 0) {
  throw new Error('public/schema/bot-api.json must contain at least one method.');
}

if (!Array.isArray(schema.types) || schema.types.length === 0) {
  throw new Error('public/schema/bot-api.json must contain at least one type.');
}

if (schema.methods.length < MIN_METHOD_COUNT || schema.types.length < MIN_TYPE_COUNT) {
  throw new Error(
    'public/schema/bot-api.json looks like a placeholder. Run npm run schema:update with a working docs connection.',
  );
}

if (schema.methodCount !== schema.methods.length || schema.typeCount !== schema.types.length) {
  throw new Error(
    'public/schema/bot-api.json methodCount/typeCount do not match the actual arrays.',
  );
}

const methodNames = new Set();
let translatedDescriptions = 0;
let expectedDescriptions = 0;
function checkDescription(item, location) {
  if (!item.description?.trim()) return;
  expectedDescriptions++;
  if (typeof item.descriptionZh !== 'string' || !/\p{Script=Han}/u.test(item.descriptionZh)) {
    throw new Error(`Missing Chinese description: ${location}`);
  }
  translatedDescriptions++;
}
for (const method of schema.methods) {
  if (!method.name || !Array.isArray(method.parameters)) {
    throw new Error(`Invalid method entry: ${JSON.stringify(method)}`);
  }

  if (methodNames.has(method.name)) {
    throw new Error(`Duplicate method entry: ${method.name}`);
  }
  methodNames.add(method.name);
  checkDescription(method, method.name);

  for (const parameter of method.parameters) {
    if (!parameter.name || typeof parameter.required !== 'boolean') {
      throw new Error(`Invalid parameter in ${method.name}: ${JSON.stringify(parameter)}`);
    }
    checkDescription(parameter, `${method.name}.${parameter.name}`);
  }
}

const typeNames = new Set();
for (const type of schema.types) {
  if (!type.name || !Array.isArray(type.fields)) {
    throw new Error(`Invalid type entry: ${JSON.stringify(type)}`);
  }

  if (typeNames.has(type.name)) {
    throw new Error(`Duplicate type entry: ${type.name}`);
  }
  typeNames.add(type.name);
  checkDescription(type, type.name);
  for (const field of type.fields) {
    if (!field.name || typeof field.required !== 'boolean') {
      throw new Error(`Invalid field in ${type.name}: ${JSON.stringify(field)}`);
    }
    checkDescription(field, `${type.name}.${field.name}`);
  }
}

// Translated prose must retain references to Telegram's literal API identifiers.
const identifiers = new Set([...methodNames, ...typeNames]);
for (const item of [...schema.methods, ...schema.types]) {
  for (const field of item.parameters || item.fields) identifiers.add(field.name);
}
for (const item of [...schema.methods, ...schema.types]) {
  for (const entry of [item, ...(item.parameters || item.fields)]) {
    const referenced = new Set(entry.description.match(/[A-Za-z_][A-Za-z0-9_]*/g) || []);
    for (const identifier of referenced) {
      if (identifier.length <= 3 || !/[A-Z_]/.test(identifier) || !identifiers.has(identifier)) continue;
      if (!entry.descriptionZh?.includes(identifier)) {
        throw new Error(`Chinese description for ${item.name}.${entry.name} loses API identifier ${identifier}.`);
      }
    }
  }
}

if (checkDocsSchema) {
  const copyJson = await readFile(docsSchemaPath, 'utf8').catch(() => '');
  if (!copyJson) {
    throw new Error('docs/schema/bot-api.json is missing. Run npm run build.');
  }

  if (JSON.stringify(JSON.parse(copyJson)) !== JSON.stringify(schema)) {
    throw new Error(
      'docs/schema/bot-api.json is out of sync with public/schema/bot-api.json. Run npm run build.',
    );
  }
}

console.log(`Validated ${schema.methods.length} methods, ${schema.types.length} types, and ${translatedDescriptions}/${expectedDescriptions} Chinese descriptions.`);
