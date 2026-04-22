export interface SidebarSection {
  id: string;
  label: string;
  indent?: boolean;
}

export interface SidebarGroup {
  title: string;
  items: SidebarSection[];
}

interface Props {
  groups: SidebarGroup[];
  activeId: string;
}

export default function ApiDocsSidebar({ groups, activeId }: Props) {
  return (
    <nav className="hidden lg:block w-[220px] shrink-0">
      <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto pr-2 space-y-5">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-2 px-2">
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = activeId === item.id;
                return (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className={`block text-sm py-1.5 rounded-lg transition-colors ${
                        item.indent ? 'pl-6 pr-2' : 'px-2'
                      } ${
                        isActive
                          ? 'bg-gray-100 text-gray-900 font-medium'
                          : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      {item.label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
