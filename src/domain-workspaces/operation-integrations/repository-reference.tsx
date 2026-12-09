import { repositoryCoordinatesFromUrl } from "../operation-contracts/repository-provider-reference.ts";

export function RepositoryReference({ reference }: { reference: string }) {
  try {
    const { owner, name } = repositoryCoordinatesFromUrl(reference);
    return <a href={`https://github.com/${owner}/${name}`} rel="noopener noreferrer" target="_blank">{owner}/{name}</a>;
  } catch {
    return reference;
  }
}
