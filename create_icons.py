#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
创建Chrome插件所需的PNG图标文件
"""

import os
from PIL import Image, ImageDraw
import io

def create_icon(size):
    """创建指定尺寸的图标"""
    # 创建图像
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    
    # 计算缩放比例
    scale = size / 128.0
    
    # 绘制渐变背景（简化版）
    # 使用紫色渐变
    for y in range(size):
        ratio = y / size
        r = int(102 + (118 - 102) * ratio)  # 从#667eea到#764ba2
        g = int(126 + (75 - 126) * ratio)
        b = int(234 + (162 - 234) * ratio)
        
        for x in range(size):
            draw.point((x, y), fill=(r, g, b, 255))
    
    # 绘制圆角矩形背景
    corner_radius = int(16 * scale)
    draw.rounded_rectangle([0, 0, size-1, size-1], radius=corner_radius, fill=(102, 126, 234, 255))
    
    # 绘制标签页
    tab_widths = [int(96 * scale), int(80 * scale), int(64 * scale), int(48 * scale)]
    tab_height = int(16 * scale)
    tab_spacing = int(24 * scale)
    start_x = int(16 * scale)
    start_y = int(24 * scale)
    
    for i, width in enumerate(tab_widths):
        y = start_y + i * tab_spacing
        draw.rounded_rectangle([start_x, y, start_x + width, y + tab_height], 
                              radius=int(8 * scale), fill=(255, 255, 255, 255))
    
    # 绘制搜索图标
    search_center_x = int(100 * scale)
    search_center_y = int(28 * scale)
    search_radius = int(12 * scale)
    
    # 搜索圆圈
    draw.ellipse([search_center_x - search_radius, search_center_y - search_radius,
                  search_center_x + search_radius, search_center_y + search_radius],
                 outline=(255, 255, 255, 255), width=int(3 * scale))
    
    # 搜索手柄
    handle_start_x = int(108 * scale)
    handle_start_y = int(36 * scale)
    handle_end_x = int(115 * scale)
    handle_end_y = int(43 * scale)
    
    draw.line([handle_start_x, handle_start_y, handle_end_x, handle_end_y],
              fill=(255, 255, 255, 255), width=int(3 * scale))
    
    return img

def main():
    """主函数"""
    # 确保icons目录存在
    icons_dir = "/Users/zhuyumeng/Documents/chrome/QuickTab/icons"
    if not os.path.exists(icons_dir):
        os.makedirs(icons_dir)
    
    # 创建不同尺寸的图标
    sizes = [16, 48, 128]
    
    for size in sizes:
        print(f"创建 {size}x{size} 图标...")
        icon = create_icon(size)
        icon_path = os.path.join(icons_dir, f"icon-{size}.png")
        icon.save(icon_path, 'PNG')
        print(f"已保存: {icon_path}")
    
    print("所有图标创建完成！")

if __name__ == "__main__":
    main()

