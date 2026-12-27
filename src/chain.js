import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import model from "../assets/models/chain.glb?url";
import { chainSilver } from "./silver.js";

let source;
export async function loadChain() {
  source ??= new GLTFLoader().loadAsync(model).catch((error) => {
    source = undefined;
    throw error;
  });
  // Share geometry, but keep transforms and material lifetimes local to each section.
  const root = (await source).scene.clone();
  const links = root.children
    .filter((mesh) => mesh.material.metalness === 1)
    .sort((a, b) => a.position.x - b.position.x);
  const silver = chainSilver();
  for (const link of links) link.material = silver;
  const middle = Math.floor(links.length / 2);
  const pitch = links[middle].position.distanceTo(links[middle + 1].position);
  return { root, links, silver, pitch };
}
