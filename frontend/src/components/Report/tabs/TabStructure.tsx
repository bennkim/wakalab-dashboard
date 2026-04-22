import type { RecipeJSON } from '../../../types/recipe';
import PositioningCard from '../PositioningCard';

interface Props {
  data: RecipeJSON;
}

export default function TabStructure({ data }: Props) {
  return (
    <div className="space-y-3">
      <PositioningCard data={data} />
    </div>
  );
}
