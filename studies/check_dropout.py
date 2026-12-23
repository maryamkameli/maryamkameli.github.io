"""A small check for MC dropout with PyTorch. No study data or trained weights.

Run with python check_dropout.py in an environment with PyTorch installed.
This isolates the evaluation-mode issue. It does not train a classifier.
"""
import torch
from torch import nn


def enable_mc_dropout(model):
    model.eval()
    for layer in model.modules():
        if isinstance(layer, (nn.Dropout, nn.Dropout1d, nn.Dropout2d, nn.Dropout3d)):
            layer.train()


@torch.inference_mode()
def check(model, x):
    batch_norm, dropout = model
    before = {k: v.clone() for k, v in batch_norm.named_buffers()}
    a, b = model(x), model(x)
    if any(not torch.equal(buf, before[k]) for k, buf in batch_norm.named_buffers()):
        raise AssertionError("Batch normalization updated during evaluation")
    if batch_norm.training or not dropout.training or torch.equal(a, b):
        raise AssertionError("Expected fixed batch statistics and variable predictions")


if __name__ == "__main__":
    torch.manual_seed(42)
    net = nn.Sequential(nn.BatchNorm1d(8), nn.Dropout(p=0.5))
    inputs = torch.randn(32, 8) + 2
    net.train()
    try:
        check(net, inputs)
    except AssertionError as err:
        if "Batch normalization updated" not in str(err):
            raise
        print("Caught the original failure mode.")
    else:
        raise AssertionError("The negative control should fail")
    net[0].reset_running_stats()
    enable_mc_dropout(net)
    check(net, inputs)
    print("Passed. Dropout varies and batch statistics stay fixed.")
