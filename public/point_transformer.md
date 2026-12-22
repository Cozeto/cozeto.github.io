# Point Transformer 中的向量注意力

<!-- [tag]: Paper、Point Cloud、Transformer -->

<!-- [description]: 相对坐标为什么在公式里加了两次？从一个点的 k 个邻居开始，拆开向量注意力和上下采样。 -->

<!-- [date]: 2025-03-04 -->

看 [Point Transformer](https://arxiv.org/abs/2012.09164) 的时候，最容易漏掉的是公式中间那个 $\odot$。之前看 [Transformer](/notes/transformer/)，一个 head 里，点 $i$ 对点 $j$ 有一个注意力分数。这里一个邻居对应的是一整条权重向量。

## 先固定一个点

输入点 $i$ 的坐标记成 $p_i$，特征记成 $x_i$。先按坐标用 kNN 找出 $k$ 个邻居，记成 $\mathcal N(i)$。将论文里的式子拆开写，方便看每一步在算什么。

$$
\begin{aligned}
\delta_{ij} &= \theta(p_i-p_j),\\
s_{ij} &= \gamma\bigl(\varphi(x_i)-\psi(x_j)+\delta_{ij}\bigr),\\
a_{ij,c} &= \frac{\exp(s_{ij,c})}{\sum_{l\in\mathcal N(i)} \exp(s_{il,c})},\\
y_i &= \sum_{j\in\mathcal N(i)}a_{ij}\odot\bigl(\alpha(x_j)+\delta_{ij}\bigr).
\end{aligned}
$$

这里 $\theta$ 把三维坐标差映射到特征维度，由两个线性层和中间的 ReLU 组成。$\varphi$、$\psi$ 和 $\alpha$ 分别对特征做投影，$\gamma$ 把关系特征映射成分数。

如果特征有 $C$ 个通道，一个中心点就有一张 $k\times C$ 的分数表。固定某一列，沿着 $k$ 个邻居做 softmax，最后每一列加起来是 1。

## 一个两行两列的例子

只取两个邻居、两个通道。假设归一化后的权重和要聚合的特征分别是

$$
A=\begin{bmatrix}0.9&0.2\\0.1&0.8\end{bmatrix},
\qquad
V=\begin{bmatrix}2&3\\6&5\end{bmatrix}.
$$

逐元素相乘，再沿邻居维求和，得到

$$
y_i=(0.9\times2+0.1\times6,\;0.2\times3+0.8\times5)=(2.4,4.6).
$$

第一个通道主要看第一个邻居，第二个通道主要看第二个邻居。对照一下 [EdgeConv](/notes/pointnet_and_dgcnn/)，那里做逐通道 max，每列也可能选中不同的邻居。这里保留了多个邻居的贡献，比例由网络学出来。

## 相对位置怎么加了两次？

看公式里 $\delta_{ij}$ 出现的位置。

- 在 $s_{ij}$ 里，它会影响**分给这个邻居多少权重**。两个特征很像的点，一个在中心点上方，一个在侧面，它们的分数可以不同。
- 在 $y_i$ 里，它会影响**这个邻居传过来什么信息**。聚合后的特征里也能带着相对位置。

可以考虑一个极端情况。假设所有邻居经过 $\alpha$ 映射之后都是同一个向量 $v$，只在计算权重时用相对位置，最后聚合出来会是什么？每个通道的权重和都是 1，答案还是 $v$。把相对位置也放进被加权的那一项，邻域的几何形状才有机会在这种情况下影响输出。

## 从一层回到整个网络

论文图 3 里的点数沿编码器逐级减少。下采样时，从点集 $S_1$ 里用 FPS 选出 $S_2$，对 $S_2$ 中的中心点回到 $S_1$ 找近邻，用逐点变换和最大池化把邻域压成一个特征向量。

做分类，到最粗一级将点特征平均池化，接 MLP 就可以了。做语义分割，每个输入点都要有预测结果，所以还要沿解码器逐级恢复点数。

看上采样时可以沿两条路径追。一路是同分辨率的跳连，另一路从更稀疏的 $S_2$ 把特征插值回 $S_1$，对齐通道后再相加。这里恢复的是原有点上的特征，和要生成一批新坐标的[点云上采样](/notes/point_cloud_upsampling/)有区别。

这么做每一层都要关心邻居是谁。到 [Point Transformer V3](/notes/point_transformer_v3/)，作者干脆重新考虑了这个找邻居的过程。
