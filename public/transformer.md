# Transformer 注意力

<!-- [tag]: Paper、Transformer、Attention -->

<!-- [description]: Transformer 中的 Q K V。 -->

<!-- [date]: 2025-03-31 -->

复习 [Attention Is All You Need](https://arxiv.org/abs/1706.03762)。这次从一个很小的例子开始，假设输入序列只有 3 个 token，先不写 batch，也只看一个 attention head。

## 一行在问什么，一列又是什么？

先把每个 token 变成一行向量。原版 Transformer 把按比例缩放过的词嵌入和位置编码**相加**，所以加完以后，每一行还是 $d_{\mathrm{model}}$ 维。原文用的是不同频率的正弦、余弦。

$$
\begin{aligned}
PE_{p,2i} &= \sin\left(p/10000^{2i/d_{\mathrm{model}}}\right),\\
PE_{p,2i+1} &= \cos\left(p/10000^{2i/d_{\mathrm{model}}}\right).
\end{aligned}
$$

记这一层的输入是 $X$，在自注意力里，拿它分别乘三组不同的投影矩阵。

$$
Q=XW^Q,\qquad K=XW^K,\qquad V=XW^V.
$$

$Q$ 和 $K$ 都是 $3\times d_k$，$V$ 是 $3\times d_v$。$QK^\top$ 得到一个 $3\times3$ 的矩阵，第 $i$ 行第 $j$ 列是第 $i$ 个 query 和第 $j$ 个 key 的点积。

$$
\operatorname{Attention}(Q,K,V)
=\operatorname{softmax}\left(\frac{QK^\top}{\sqrt{d_k}}+M\right)V.
$$

沿每一行做 softmax。假设第 2 行算出来是 $(0.1,0.6,0.3)$，这个位置的输出就是 $0.1v_1+0.6v_2+0.3v_3$。所以看图的时候可以直接看一行，当前这个位置从其他各个位置拿了多少信息。

为什么要除以 $\sqrt{d_k}$？按原文的简化假设，query 和 key 各维独立、均值为 0、方差为 1，$d_k$ 项乘积相加，方差就成了 $d_k$。先按标准差缩放，可以减轻点积过大导致 softmax 饱和的问题。

## 两种 mask 容易画反

公式里的 $M$ 加在 softmax 之前。允许访问的位置加 0，要遮住的位置加负无穷。

**Padding mask** 和输入长度有关。比如同一个 batch 里，这句话只有两个词，第三个位置用来补齐。其他位置不该从这个补出来的 token 取信息，因此要挡住第 3 列。

**Causal mask** 和生成顺序有关。训练解码器时，可以一次喂入右移后的目标序列，但预测当前位置时不能看到后面的答案。

$$
M_{\mathrm{causal}}=
\begin{bmatrix}
0&-\infty&-\infty\\
0&0&-\infty\\
0&0&0
\end{bmatrix}.
$$

看第 2 行就明白了，第 3 列被挡住，softmax 以后只剩前两项分配权重。假设三项原始分数都是 0，加完 mask 再做 softmax 就是 $(0.5,0.5,0)$。如果先做 softmax 再把最后一项直接抹掉，会得到 $(1/3,1/3,0)$，这一行加起来就小于 1 了。

## 多头最后怎么拼？

原文的 base 模型是 8 个 head，每个 head 自己做投影、算注意力。这里每个 $V$ 有 64 维，三个 token 经过一个 head 还是 $3\times64$，沿最后一维拼起来就是 $3\times512$，再乘输出矩阵 $W^O$。

这里还有两处经常一起画在网络图里。

- **Add & Norm**。原版结构是 $\operatorname{LayerNorm}(X+\operatorname{Sublayer}(X))$，省略了 dropout。LayerNorm 在每个位置自己的特征维上做归一化。
- **Feed Forward**。对每个位置使用同一组参数。原版 base 模型先从 512 维升到 2048 维，过 ReLU，再投影回 512 维，维度对上以后才能做残差相加。

## 解码器的两次注意力分别看谁？

假设要生成的目标是「我 喜欢 猫」。训练时给解码器的输入右移一位。

| 位置 | 解码器输入 | 要预测的词 | 自注意力能看到的内容 |
| --- | --- | --- | --- |
| 1 | 起始符 | 我 | 起始符 |
| 2 | 我 | 喜欢 | 起始符、我 |
| 3 | 喜欢 | 猫 | 起始符、我、喜欢 |

第一次是带因果掩码的自注意力，$Q,K,V$ 都来自解码器这一侧。第二次是交叉注意力，$Q$ 来自解码器刚更新的特征，$K,V$ 来自编码器输出。假设源句有 5 个 token，这次的分数表就是 $3\times5$，每一行都可以去看源句的 5 个位置，仍然要排除 padding。

最后用线性层把特征投到词表大小，再做 softmax 得到下一个 token 的概率。推理时从起始符开始，把生成的 token 接回输入，继续算下一个位置。

回到点云里再看，XYZ 本身就带着位置。把这张按序列位置分配权重的表换成按邻域、按通道分配权重，就能接着看 [Point Transformer 的向量注意力](/notes/point_transformer/) 了。
