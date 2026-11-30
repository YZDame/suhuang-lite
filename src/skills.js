import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const names = ['suhuang-spec', 'suhuang-adapter', 'suhuang-stats'];
const providerName = 'suhuang-lite';
const candidates = async () => Promise.all(names.map(async name => {
  const url = new URL(`../skills/${name}/SKILL.md`, import.meta.url);
  const markdown = await readFile(url, 'utf8');
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(markdown);
  const data = parse(frontmatter?.[1] ?? '');
  if (data?.name !== name || typeof data.description !== 'string') {
    throw new Error(`Invalid bundled skill: ${name}`);
  }
  return {
    name,
    description: data.description,
    path: fileURLToPath(url),
    source: 'bundled',
    provider: providerName,
    invocation: { modelInvocable: true, userInvocable: true },
    resourceBase: { kind: 'directory', path: fileURLToPath(new URL('./', url)) },
    content: markdown.slice(frontmatter[0].length).trim(),
  };
}));

export function registerSkills(ctx) {
  let entries;
  function load() {
    entries ??= candidates();
    return entries;
  }
  ctx.skills.registerProvider(() => ({
    name: providerName,
    async list() {
      return (await load()).map(({ content: _content, ...skill }) => ({
        ...skill, rank: 600, locator: skill.name,
      }));
    },
    async get(candidate) {
      return (await load()).find(skill => skill.name === candidate.locator);
    },
  }));
}
