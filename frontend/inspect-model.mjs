
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const loader = new GLTFLoader();

loader.load(
  "/models/Ch33_nonPBR.glb",
  (gltf) => {
    console.log("MODEL INSPECTION");
    console.log("Animations:", gltf.animations.length);

    gltf.scene.traverse((object) => {
      if (object.isSkinnedMesh) {
        console.log("SKINNED MESH:", object.name);
        console.log(
          "SKELETON BONES:",
          object.skeleton.bones.map((bone) => bone.name)
        );
      }
    });

    gltf.animations.forEach((animation) => {
      console.log("CLIP:", animation.name, animation.duration);
    });
  },
  undefined,
  (error) => console.error("Model inspection failed:", error)
);
