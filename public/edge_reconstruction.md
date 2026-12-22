# 边缘重建

<!-- [tag]: Paper、3D Reconstruction、Edge Reconstruction -->

<!-- [description]: 记录点云基元拟合中，表面分割与边界检测如何配合。 -->

<!-- [date]: 2026-05-12 -->

最近要做边缘重建相关的东西，开一篇大文档记录一下相关知识和论文阅读记录

## Surface and Edge Detection for Primitive Fitting of Point Clouds

面边检测 然后 基元拟合

出发点：现有基于分割的基元拟合只做了基元的分割而忽略了边这一基元的边界，导致拟合结构不完整不准确。

