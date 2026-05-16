import { Controller, Get, Post, UseGuards } from '@nestjs/common';
import { InsightsService } from './insights.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtUser } from '../auth/jwt-user.interface';

@Controller('insights')
@UseGuards(JwtAuthGuard)
export class InsightsController {
  constructor(private readonly insightsService: InsightsService) {}

  @Post('generate')
  async generate(@CurrentUser() user: JwtUser) {
    const insight = await this.insightsService.generateInsight(user.userId);
    return {
      summary: insight.summary,
      risk_level: insight.risk_level,
      action_items: insight.action_items ?? [],
    };
  }

  @Get('latest')
  async getLatest(@CurrentUser() user: JwtUser) {
    const insight = await this.insightsService.getLatestInsight(user.userId);
    return {
      id: insight.id,
      summary: insight.summary,
      risk_level: insight.risk_level,
      action_items: insight.action_items ?? [],
      created_at: insight.created_at,
    };
  }
}
