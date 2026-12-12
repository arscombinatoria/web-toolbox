import { toolGroups } from '../registry';
import { toolUrl } from '../router';
import { createIcon } from './icon';

export function mountHome(container: HTMLElement): () => void {
  const view = document.createElement('div');
  view.className = 'home';
  view.innerHTML = '<h1 tabindex="-1">ツールを選ぶ</h1>';
  for (const category of toolGroups) {
    const group = document.createElement('section');
    const heading = document.createElement('h2');
    heading.id = `home-${category.id}`;
    heading.textContent = category.name;
    const list = document.createElement('ul');
    list.className = 'home-tools';
    list.setAttribute('aria-labelledby', heading.id);
    for (const tool of category.tools) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.className = 'tool-card';
      link.href = toolUrl(tool.id).href;
      link.dataset.toolId = tool.id;
      const title = document.createElement('h3');
      title.append(createIcon(tool.icon), tool.name);
      const description = document.createElement('p');
      description.textContent = tool.description;
      link.append(title, description);
      item.append(link);
      list.append(item);
    }
    group.append(heading, list);
    view.append(group);
  }
  container.append(view);
  return () => view.remove();
}
