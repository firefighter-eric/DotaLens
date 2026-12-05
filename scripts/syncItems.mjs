import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertAllowedUrl,
  assertCatalogIntegrity,
  assertSourceEntryCount,
  commitCatalogSnapshot,
  DOTA2_DATA_ORIGINS,
  fetchImageResource,
  fetchJsonResource,
  mapWithConcurrency,
  OPEN_DOTA_API_ORIGINS,
  STEAM_CDN_ORIGINS,
} from './syncUtils.mjs';
import { itemCatalog as previousItemCatalog } from '../src/data/itemCatalog.js';

const STEAM_CDN_SITE = 'https://cdn.steamstatic.com';
const OPEN_DOTA_ITEM_IDS_API = 'https://api.opendota.com/api/constants/item_ids';
const OPEN_DOTA_ITEMS_API = 'https://api.opendota.com/api/constants/items';
const DOTA2_ITEM_LIST_ZH_API = 'https://www.dota2.com/datafeed/itemlist?language=schinese';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const outputFile = path.join(projectRoot, 'src', 'data', 'itemCatalog.js');
const detailsFile = path.join(projectRoot, 'public', 'data', 'itemDetails.json');
const iconDir = path.join(projectRoot, 'public', 'assets', 'items');
const DOWNLOAD_CONCURRENCY = 8;
const MIN_ITEM_ENTRIES = 300;
const MAX_SNAPSHOT_DROP_RATIO = 0.15;
const MAX_ASSET_DROP_RATIO = 0.2;

const sanitizeFileName = (value) => String(value).replace(/[^a-zA-Z0-9._-]/g, '_');
const toObject = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});

const toSteamCdnUrl = (value) => {
  if (!value) {
    return '';
  }
  return assertAllowedUrl(
    new URL(value, STEAM_CDN_SITE),
    STEAM_CDN_ORIGINS,
    'item icon'
  ).toString();
};

const prettifyToken = (value) =>
  String(value ?? '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

const resolveItemName = (detail, token) => {
  const objectDetail = toObject(detail);
  return objectDetail.dname || objectDetail.localized_name || objectDetail.name || prettifyToken(token);
};

const buildIdToTokenMap = (payload) => {
  const source = toObject(payload);
  const map = new Map();

  Object.entries(source).forEach(([key, value]) => {
    const idFromKey = Number.parseInt(key, 10);
    if (Number.isFinite(idFromKey) && idFromKey > 0) {
      map.set(idFromKey, String(value));
      return;
    }

    const idFromValue = Number.parseInt(String(value), 10);
    if (Number.isFinite(idFromValue) && idFromValue > 0) {
      map.set(idFromValue, String(key));
    }
  });

  return map;
};

const toIconFileName = (token, extension) => sanitizeFileName(`${token}${extension}`);

const downloadIcon = async (token, remoteUrl, targetDir) => {
  if (!remoteUrl) {
    return null;
  }

  const image = await fetchImageResource(remoteUrl, {
    allowedOrigins: STEAM_CDN_ORIGINS,
    label: `item ${token} icon`,
  });
  const fileName = toIconFileName(token, image.extension);
  const filePath = path.join(targetDir, fileName);
  await writeFile(filePath, image.buffer);

  return {
    localPath: `/assets/items/${fileName}`,
    sourceUrl: image.finalUrl,
  };
};

const buildZhNameMaps = (payload) => {
  const byId = new Map();
  const byToken = new Map();
  const list = Array.isArray(payload?.result?.data?.itemabilities)
    ? payload.result.data.itemabilities
    : [];
  for (const entry of list) {
    const loc = typeof entry?.name_loc === 'string' ? entry.name_loc.trim() : '';
    if (!loc || loc.startsWith('#DOTA_')) continue;
    const id = Number(entry?.id);
    if (Number.isFinite(id) && id > 0) {
      byId.set(id, loc);
    }
    const token = String(entry?.name ?? '').replace(/^item_/, '').trim();
    if (token) {
      byToken.set(token, loc);
    }
  }
  return { byId, byToken };
};

const extractItemDetails = (detail) => {
  const src = toObject(detail);
  const cost = Number.isFinite(Number(src.cost)) && Number(src.cost) > 0 ? Number(src.cost) : null;
  const cd = Number.isFinite(Number(src.cd)) && Number(src.cd) > 0 ? Number(src.cd) : null;
  const mc = Number.isFinite(Number(src.mc)) && Number(src.mc) > 0 ? Number(src.mc) : null;
  const attrib = Array.isArray(src.attrib)
    ? src.attrib
        .filter((a) => a && (a.display || (a.key && a.value != null)))
        .map((a) => {
          if (typeof a.display === 'string' && a.display.trim()) {
            return a.display.replace(/\{value\}/g, String(a.value ?? '')).trim();
          }
          return `${prettifyToken(a.key)}: ${a.value}`;
        })
    : [];
  const abilities = Array.isArray(src.abilities)
    ? src.abilities
        .filter((ab) => ab && (ab.title || ab.description))
        .map((ab) => ({
          type: ab.type || '',
          title: String(ab.title ?? '').trim(),
          description: String(ab.description ?? '').trim(),
        }))
    : [];
  const hint = Array.isArray(src.hint)
    ? src.hint.map((line) => String(line ?? '').trim()).filter(Boolean)
    : [];
  const notes = typeof src.notes === 'string' && src.notes.trim() ? src.notes.trim() : '';
  const lore = typeof src.lore === 'string' && src.lore.trim() ? src.lore.trim() : '';
  const components = Array.isArray(src.components)
    ? src.components.map((c) => String(c ?? '').trim()).filter(Boolean)
    : [];
  const out = {};
  if (cost !== null) out.cost = cost;
  if (cd !== null) out.cd = cd;
  if (mc !== null) out.mc = mc;
  if (attrib.length) out.attrib = attrib;
  if (abilities.length) out.abilities = abilities;
  if (hint.length) out.hint = hint;
  if (notes) out.notes = notes;
  if (lore) out.lore = lore;
  if (components.length) out.components = components;
  return out;
};

const buildCatalogContent = (catalog) => {
  const generatedAt = new Date().toISOString();
  const lines = [
    '// This file is generated by scripts/syncItems.mjs',
    `// Generated at: ${generatedAt}`,
    '// Rich item metadata (attributes, abilities, lore, components) is stored in public/data/itemDetails.json.',
    '',
    'export const itemCatalog = [',
    ...catalog.map(({ id, key, nameEn, nameZh, cost, icon }) =>
      `  ${JSON.stringify({ id, key, nameEn, nameZh, cost, icon })},`
    ),
    '];',
    '',
    'export const itemCatalogById = new Map(itemCatalog.filter((item) => Number.isFinite(item.id)).map((item) => [item.id, item]));',
    'export const itemCatalogByKey = new Map(itemCatalog.map((item) => [item.key, item]));',
    '',
  ];

  return lines.join('\n');
};

const run = async () => {
  await mkdir(path.dirname(iconDir), { recursive: true });
  const stagingDir = await mkdtemp(
    path.join(path.dirname(iconDir), '.items-sync-')
  );

  try {
    const [itemIdsPayload, itemsPayload, zhItemsPayload] = await Promise.all([
      fetchJsonResource(OPEN_DOTA_ITEM_IDS_API, {
        allowedOrigins: OPEN_DOTA_API_ORIGINS,
        label: 'OpenDota item IDs',
      }),
      fetchJsonResource(OPEN_DOTA_ITEMS_API, {
        allowedOrigins: OPEN_DOTA_API_ORIGINS,
        label: 'OpenDota item definitions',
      }),
      fetchJsonResource(DOTA2_ITEM_LIST_ZH_API, {
        allowedOrigins: DOTA2_DATA_ORIGINS,
        label: 'Dota 2 Chinese item list',
      }).catch(() => null),
    ]);

    const idToToken = buildIdToTokenMap(itemIdsPayload);
    const itemDefs = toObject(itemsPayload);
    const zhMaps = buildZhNameMaps(zhItemsPayload);
    const minimumSourceEntries = Math.max(
      MIN_ITEM_ENTRIES,
      Math.ceil(previousItemCatalog.length * (1 - MAX_SNAPSHOT_DROP_RATIO))
    );
    assertSourceEntryCount(idToToken, {
      label: 'OpenDota item ID definitions',
      minEntries: minimumSourceEntries,
    });
    assertSourceEntryCount(itemDefs, {
      label: 'OpenDota item definitions',
      minEntries: minimumSourceEntries,
    });
    const tokenToId = new Map();
    idToToken.forEach((token, id) => {
      tokenToId.set(token, id);
    });

    const tokens = [
      ...new Set([...tokenToId.keys(), ...Object.keys(itemDefs)]),
    ].sort((a, b) => {
      const idA = tokenToId.get(a) ?? Number.MAX_SAFE_INTEGER;
      const idB = tokenToId.get(b) ?? Number.MAX_SAFE_INTEGER;
      if (idA !== idB) {
        return idA - idB;
      }
      return a.localeCompare(b);
    });

    const catalog = await mapWithConcurrency(
      tokens,
      DOWNLOAD_CONCURRENCY,
      async (token) => {
        const detail = toObject(itemDefs[token]);
        const id = tokenToId.get(token);
        const nameEn = resolveItemName(detail, token);
        const baseToken = token.startsWith('recipe_') ? token.slice(7) : '';
        const directZh = (Number.isFinite(id) ? zhMaps.byId.get(id) : null) || zhMaps.byToken.get(token) || null;
        const recipeBaseZh = !directZh && baseToken ? zhMaps.byToken.get(baseToken) : null;
        const nameZh = directZh || (recipeBaseZh ? `${recipeBaseZh} 卷轴` : null);
        const cost = Number.isFinite(Number(detail.cost)) && Number(detail.cost) > 0 ? Number(detail.cost) : null;
        const remoteUrl = toSteamCdnUrl(detail.img);
        let icon;
        try {
          icon = await downloadIcon(token, remoteUrl, stagingDir);
        } catch (error) {
          throw new Error(`Item ${token} icon failed: ${error.message}`, {
            cause: error,
          });
        }

        return {
          id: Number.isFinite(id) ? id : null,
          key: token,
          nameEn,
          nameZh,
          cost,
          icon: icon?.localPath ?? '',
          iconSource: icon?.sourceUrl ?? remoteUrl,
        };
      }
    );
    assertCatalogIntegrity(catalog, {
      label: 'item catalog',
      minEntries: MIN_ITEM_ENTRIES,
      allowMissingIds: true,
      minValidIds: minimumSourceEntries,
      assetField: 'icon',
      assetExpectedField: 'iconSource',
      minExpectedAssets: minimumSourceEntries,
      minAssetCoverage: 1,
      previousCatalog: previousItemCatalog,
      maxEntryDropRatio: MAX_SNAPSHOT_DROP_RATIO,
      maxValidIdDropRatio: MAX_SNAPSHOT_DROP_RATIO,
      maxAssetDropRatio: MAX_ASSET_DROP_RATIO,
    });

    const detailsByKey = {};
    for (const item of catalog) {
      const extracted = extractItemDetails(itemDefs[item.key]);
      if (Object.keys(extracted).length > 0) {
        detailsByKey[item.key] = extracted;
      }
    }
    await mkdir(path.dirname(detailsFile), { recursive: true });
    await writeFile(detailsFile, `${JSON.stringify(detailsByKey)}\n`, 'utf8');

    await commitCatalogSnapshot({
      stagingDir,
      targetDir: iconDir,
      catalogFile: outputFile,
      catalogContent: buildCatalogContent(catalog),
    });
    console.log(
      `Saved ${catalog.length} items with concurrency ${DOWNLOAD_CONCURRENCY} to ${outputFile}`
    );
  } catch (error) {
    await rm(stagingDir, { recursive: true, force: true });
    if (error instanceof AggregateError) {
      error.errors.forEach((failure) => console.error(failure.message));
    }
    throw error;
  }
};

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
